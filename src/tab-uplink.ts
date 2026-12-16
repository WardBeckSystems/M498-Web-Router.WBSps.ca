/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The uplink: the audio of a stream in this page, sent to a named ingest of the Tap.
 *
 * Why: the audio of a shared tab is only in this page (user, 2026-12-09: "i cant seem to route the browser to the other
 * modules"). While a tab is shared, the page sends it to the Tap. There it is the MXL flow wbs-flow-browser-tab, as
 * any other input (Browser.WBSps.ca rust/ingest.rs): router outputs, faders, PLACEMENT, meters.
 * Why a separate file: the uplink is one job. web-router.ts uses it for CH 2. The Browser faces use it through the
 * shell (src/modules/tab-uplink.ts).
 *
 * - The stream goes into its own AudioContext at 48 kHz (another rate is resampled here), then into an AudioWorklet
 *   (a ScriptProcessor where there is none) that gives 40 ms at a time.
 * - The audio goes as raw little-endian Float32, interleaved L R, in binary messages on one WebSocket to
 *   /api/ingest/browser-tab (user, 2026-12-09: a page of browser-tab 204s, 25 POSTs each second).
 * - A Tap without the socket gets POSTs, one at a time (the page has six connections to the Tap). What comes in
 *   meanwhile waits and goes with the next POST. After 200 ms of wait, the oldest audio goes.
 * - The Tap plays it approx. 80 ms late (its queue: two messages, so that a late one leaves no gap), plus the
 *   network time.
 *
 * Any named ingest of the Tap works in the same way (user, 2026-12-12: "and then another called web browser
 * microphone"; XTM #83, Browser.WBSps.ca): `path` and `channels` tell which (the microphone: /api/ingest/browser-mic,
 * mono). The page has one tab uplink (sharedTabUplink).
 */

/** The sample rate of the ingest, in Hz. Why: the Tap takes 48 kHz only; other rates are resampled here. */
const RATE = 48000;
/** The frames in each message: 40 ms. Why: the worklet gives 40 ms at a time; the Tap queues two before it plays. */
const CHUNK = 1920;
/** The maximum frames that wait while a POST is out: 200 ms. Why: the delay stays short; the oldest audio goes. */
const MAX_WAIT = 9600;
/** The wait after the Tap refused a POST, in ms. Why: a Tap that refuses must not get 25 POSTs each second. */
const BACKOFF_MS = 2000;
/** The ingest path of the shared tab. Why: it is the default path of a TabUplink. */
export const TAB_PATH = '/api/ingest/browser-tab';

/**
 * Gives the source of the worklet for `ch` channels (1: the left and right summed, half each).
 *
 * Why: the worklet gives 40 ms at a time on the audio thread.
 */
const worklet = (ch: 1 | 2) => `
class WbsUplink${ch} extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(${CHUNK * ch}); this.n = 0; }
  process(inputs) {
    const i = inputs[0];
    if (i && i.length) {
      const l = i[0], r = i[1] || i[0];
      for (let k = 0; k < l.length; k++) {
        ${ch === 2 ? 'this.b[this.n++] = l[k]; this.b[this.n++] = r[k];' : 'this.b[this.n++] = i[1] ? (l[k] + r[k]) * 0.5 : l[k];'}
        if (this.n === this.b.length) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(${CHUNK * ch}); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('wbs-uplink-${ch}', WbsUplink${ch});
`;

/**
 * Sends the audio of one stream to a named ingest of the Tap.
 *
 * Why: the audio of a shared tab or a microphone is only in this page. The Tap needs it as a flow.
 */
export class TabUplink {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private nodes: AudioNode[] = [];
  private wait: Float32Array[] = [];
  private waitFrames = 0;
  private busy = false;
  private quietUntil = 0;
  /** The carry of the resampler: where the next output frame is (input frames, −1 … 0 = between the last frame and this). */
  private rsT = 0;
  private rsPrev: number[] = [0, 0];
  /** The peak of each channel, held and falling (the meters of the BROWSER rack read it). */
  private held: number[] = [];
  private heldAt = 0;
  /** The mean square of each channel, averaged over approx. 300 ms (a VU's time), and its time. */
  private ms: number[] = [];
  private msAt = 0;
  /** The socket for the audio (null: not open yet, or POSTs). */
  private ws: WebSocket | null = null;
  /** The socket failed: POST until this time. */
  private postUntil = 0;
  /** Increases at each start and stop. A start that still opens when stopped does not continue. */
  private gen = 0;

  /** Makes an uplink to `path` with `ch` channels. Why: the tab uses the defaults; the microphone uses /api/ingest/browser-mic, mono. */
  constructor(private readonly daemonUrl: () => string, private readonly path = TAB_PATH, private readonly ch: 1 | 2 = 2) {}

  /** Gives the peak of each channel in dBFS, held and falling approx. 20 dB each second (−120: nothing). Why: the VUs of the BROWSER rack show it. */
  peakDb(): number[] {
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    return Array.from({ length: this.ch }, (_, c) => { const p = (this.held[c] ?? 0) * fall; return p > 1e-6 ? 20 * Math.log10(p) : -120; });
  }

  /**
   * Gives the VU level of each channel in dB, as a sine of that level would read: the 300 ms average (RMS) + 3 dB
   * (−120: nothing). With no chunks it falls with the same 300 ms time.
   *
   * Why: a VU reads the average, not the peak. The needles of the BROWSER rack read peakDb before: a peak that jumps
   * at each 40 ms chunk and falls 20 dB/s made them pulse (user, 2026-12-12: "it is just pulsing"). +3 dB keeps the
   * calibration: a −18 dBFS tone still reads 0 VU.
   */
  vuDb(): number[] {
    const k = Math.exp(-(performance.now() - this.msAt) / 300);
    return Array.from({ length: this.ch }, (_, c) => { const m = (this.ms[c] ?? 0) * k * 2; return m > 1e-12 ? 10 * Math.log10(m) : -120; });
  }

  /** Sends `stream`, or nothing when it is null. Why: the router and the BROWSER rack call it at each change of the share. */
  sync(stream: MediaStream | null): void {
    // A pop-out has a copy of the main window's share. Only the main window sends it, else the Tap gets it two times.
    if ((stream as any)?.__wbsOfOpener) stream = null;
    if (stream === this.stream) return;
    this.stop();
    if (stream) void this.start(stream);
  }

  /** Tells if a stream is sent now. Why: the TAP screens show it. */
  get sending(): boolean { return this.stream !== null; }

  /** Stops the stream, the context and the socket. Why: `sync` with a new stream, or with null, calls it. */
  stop(): void {
    this.gen++;
    this.stream = null;
    this.nodes.forEach((n) => { try { n.disconnect(); } catch { /* gone */ } });
    this.nodes = [];
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.wait = [];
    this.waitFrames = 0;
    this.held = [];
    this.closeSocket();
  }

  /** Closes the socket without its handlers. Why: a closed socket must not set the POST fallback. */
  private closeSocket(): void {
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.onerror = null; try { ws.close(); } catch { /* gone */ } }
  }

  /**
   * Gives the open socket. It opens one when necessary. It gives null while the socket opens, or while POSTs are used (it failed lately).
   *
   * Why: a Tap without the socket (an older Tap) gets POSTs.
   */
  private socket(): WebSocket | null {
    if (this.ws) return this.ws.readyState === WebSocket.OPEN ? this.ws : null;
    if (performance.now() < this.postUntil) return null;
    let ws: WebSocket;
    try { ws = new WebSocket(`${this.daemonUrl().replace(/^http/, 'ws')}${this.path}`); } catch { this.postUntil = performance.now() + 30_000; return null; }
    ws.binaryType = 'arraybuffer';
    const gen = this.gen;
    let opened = false;
    ws.onopen = () => { opened = true; if (gen === this.gen) this.send(); };
    // Never opened: an older Tap; use POSTs for some time. Closed after it worked: open again at the next chunk.
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!opened) this.postUntil = performance.now() + 30_000;
    };
    this.ws = ws;
    return null;
  }

  /**
   * Opens a context at 48 kHz (or at its own rate, resampled here) and connects the stream to the worklet (or a
   * ScriptProcessor where there is no worklet).
   *
   * Why: the audio must leave in 40 ms chunks of 48 kHz Float32.
   */
  private async start(stream: MediaStream): Promise<void> {
    const gen = ++this.gen;
    this.stream = stream;
    this.rsT = 0;
    this.rsPrev = Array(this.ch).fill(0);
    // 48 kHz where the browser takes a stream at another rate (Chrome). Else its own rate, resampled here (Firefox).
    let ctx: AudioContext;
    let src: MediaStreamAudioSourceNode;
    try {
      ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
      try { src = ctx.createMediaStreamSource(stream); } catch {
        void ctx.close();
        ctx = new AudioContext({ latencyHint: 'interactive' });
        src = ctx.createMediaStreamSource(stream);
      }
    } catch { return; }
    this.ctx = ctx;
    const rate = ctx.sampleRate;
    const take = (b: Float32Array) => { if (gen === this.gen) this.chunk(rate === RATE ? b : this.resample(b, rate)); };
    const mute = ctx.createGain();
    mute.gain.value = 0; // The destination pulls the audio, but nobody hears it.
    mute.connect(ctx.destination);
    let node: AudioNode | null = null;
    if (ctx.audioWorklet) {
      try {
        const url = URL.createObjectURL(new Blob([worklet(this.ch)], { type: 'application/javascript' }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        if (gen !== this.gen) return;
        const w = new AudioWorkletNode(ctx, `wbs-uplink-${this.ch}`, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [this.ch] });
        w.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data);
        node = w;
      } catch { node = null; }
    }
    if (gen !== this.gen) return;
    if (!node) {
      const sp = ctx.createScriptProcessor(2048, 2, 2);
      sp.onaudioprocess = (e) => {
        const two = e.inputBuffer.numberOfChannels > 1;
        const l = e.inputBuffer.getChannelData(0), r = two ? e.inputBuffer.getChannelData(1) : l;
        const b = new Float32Array(l.length * this.ch);
        if (this.ch === 2) for (let k = 0; k < l.length; k++) { b[2 * k] = l[k]; b[2 * k + 1] = r[k]; }
        else for (let k = 0; k < l.length; k++) b[k] = two ? (l[k] + r[k]) * 0.5 : l[k];
        take(b);
      };
      node = sp;
    }
    src.connect(node);
    node.connect(mute);
    this.nodes = [src, node, mute];
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  /** Changes interleaved frames at `rate` to 48 kHz, linear, with a carry across chunks. Why: Firefox opens the context at its own rate. */
  private resample(b: Float32Array, rate: number): Float32Array {
    const ch = this.ch, n = b.length / ch, step = rate / RATE;
    const out: number[] = [];
    let t = this.rsT;
    while (t < n - 1) {
      const i = Math.floor(t), f = t - i;
      for (let c = 0; c < ch; c++) {
        const v0 = i < 0 ? this.rsPrev[c]! : b[ch * i + c]!;
        out.push(v0 + (b[ch * (i + 1) + c]! - v0) * f);
      }
      t += step;
    }
    this.rsT = t - n;
    if (n > 0) this.rsPrev = Array.from(b.subarray(ch * (n - 1), ch * n));
    return Float32Array.from(out);
  }

  /**
   * Takes one chunk: it updates the held peak, adds the chunk to the wait queue (the oldest go after 200 ms) and sends.
   *
   * Why: the worklet gives a chunk each 40 ms.
   */
  private chunk(b: Float32Array): void {
    if (!b.length) return;
    // The peak: the held peak after its fall, or the peak of this chunk when it is higher.
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    const pk = Array.from({ length: this.ch }, (_, c) => (this.held[c] ?? 0) * fall);
    for (let k = 0; k < b.length; k++) { const c = k % this.ch, v = Math.abs(b[k]!); if (v > pk[c]!) pk[c] = v; }
    this.held = pk;
    this.heldAt = performance.now();
    // The VU average: the mean square of this chunk into the 300 ms average (the chunk's own length as the step).
    const n = b.length / this.ch, step = 1 - Math.exp(-(n / RATE * 1000) / 300), gap = Math.exp(-Math.max(0, this.heldAt - this.msAt - n / RATE * 1000) / 300);
    const sq = new Array<number>(this.ch).fill(0);
    for (let k = 0; k < b.length; k++) sq[k % this.ch]! += b[k]! * b[k]!;
    this.ms = sq.map((v, c) => (this.ms[c] ?? 0) * gap * (1 - step) + (v / n) * step);
    this.msAt = this.heldAt;
    this.wait.push(b);
    this.waitFrames += b.length / this.ch;
    while (this.waitFrames > MAX_WAIT && this.wait.length > 1) this.waitFrames -= this.wait.shift()!.length / this.ch;
    this.send();
  }

  /**
   * Sends what waits: on the socket, or with one POST at a time.
   *
   * Why: the page has six connections to the Tap; one POST at a time keeps the others free.
   */
  private send(): void {
    if (this.busy || !this.waitFrames || !this.stream) return;
    if (performance.now() < this.quietUntil) { this.wait = []; this.waitFrames = 0; return; }
    const ws = this.socket();
    // The socket opens: the chunks wait (the oldest go after 200 ms).
    if (!ws && this.ws) return;
    const body = new Float32Array(this.waitFrames * this.ch);
    let at = 0;
    for (const b of this.wait) { body.set(b, at); at += b.length; }
    this.wait = [];
    this.waitFrames = 0;
    if (ws) {
      // More than 200 ms did not go out yet: the network is too slow, so this chunk is dropped.
      if (ws.bufferedAmount < MAX_WAIT * 4 * this.ch) ws.send(body);
      return;
    }
    this.busy = true;
    fetch(`${this.daemonUrl()}${this.path}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body, cache: 'no-store' })
      .then((r) => { if (!r.ok) this.quietUntil = performance.now() + BACKOFF_MS; })
      .catch(() => { this.quietUntil = performance.now() + BACKOFF_MS; })
      .finally(() => { this.busy = false; if (this.waitFrames >= CHUNK) this.send(); });
  }
}

/** The one tab uplink of the page. Why: a tab is sent one time only. */
let tabOne: TabUplink | null = null;
/**
 * Gives the one tab uplink of the page. The address of the first caller's Tap is the address that it sends to.
 *
 * Why: the CH 2 of the router and the WEB BROWSER RECEIVER of the BROWSER rack share it, so that a tab is never sent two times.
 */
export function sharedTabUplink(daemonUrl: () => string): TabUplink {
  return (tabOne ??= new TabUplink(daemonUrl));
}
