/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The shared tab, sent to the TAP (user, 2026-12-09: "i cant seem to route the browser to the other modules"): the tab's
 * audio is only in this page, so while a tab is shared the page sends it to the TAP, where it is the MXL flow
 * wbs-flow-browser-tab like any other input (the TAP's apps/router ingest.rs): router outputs, faders, PLACEMENT, meters.
 *
 * The tab's stream → its own AudioContext at 48 kHz (another rate is resampled here) → an AudioWorklet (ScriptProcessor
 * where there is none) that hands over 40 ms at a time → raw little-endian Float32, interleaved L R, as binary messages
 * on one WebSocket to /api/ingest/browser-tab (user, 2026-12-09: a page of browser-tab 204s, 25 POSTs a second). A TAP
 * without the socket: POST, one at a time (the page has six connections to the TAP); what comes in meanwhile waits and
 * goes with the next; more than 200 ms waiting, the oldest goes. ~40 ms late in the TAP (its queue) plus the trip.
 *
 * Any named ingest of the TAP the same way (user, 2026-12-12: "and then another called web browser microphone"; XTM #83,
 * Browser.WBSps.ca): `path` and `channels` say which (the microphone: /api/ingest/browser-mic, mono). The tab's own
 * uplink is one for the whole page (sharedTabUplink): the router's CH 2 and the BROWSER rack's WEB BROWSER RECEIVER
 * drive the same one, so a tab is never sent twice.
 */

const RATE = 48000;
/** frames per POST: 40 ms */
const CHUNK = 1920;
/** most frames waiting while a POST is out: 200 ms */
const MAX_WAIT = 9600;
/** a TAP that refused: try again after this */
const BACKOFF_MS = 2000;
export const TAB_PATH = '/api/ingest/browser-tab';

/** the worklet for `ch` channels (1: the left and right summed, half each) */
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

export class TabUplink {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private nodes: AudioNode[] = [];
  private wait: Float32Array[] = [];
  private waitFrames = 0;
  private busy = false;
  private quietUntil = 0;
  /** the resampler's carry: where the next output frame is (input frames, -1 … 0 = between the last frame and this) */
  private rsT = 0;
  private rsPrev: number[] = [0, 0];
  /** each channel's peak, held and falling (the BROWSER rack's meters read it) */
  private held: number[] = [];
  private heldAt = 0;
  /** the socket the audio goes on (null: not open yet, or POSTs) */
  private ws: WebSocket | null = null;
  /** the socket failed: POST instead until this time */
  private postUntil = 0;
  /** bumped on every start / stop: a start still opening when stopped does not go on */
  private gen = 0;

  constructor(private readonly daemonUrl: () => string, private readonly path = TAB_PATH, private readonly ch: 1 | 2 = 2) {}

  /** Each channel's peak in dBFS, held and falling ~20 dB a second (−120: nothing). */
  peakDb(): number[] {
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    return Array.from({ length: this.ch }, (_, c) => { const p = (this.held[c] ?? 0) * fall; return p > 1e-6 ? 20 * Math.log10(p) : -120; });
  }

  /** Send `stream` (the shared tab) or, null, nothing. */
  sync(stream: MediaStream | null): void {
    if (stream === this.stream) return;
    this.stop();
    if (stream) void this.start(stream);
  }

  get sending(): boolean { return this.stream !== null; }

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

  private closeSocket(): void {
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.onerror = null; try { ws.close(); } catch { /* gone */ } }
  }

  /** The socket, opened when wanted; null while it opens, or when POSTs are the way (it failed lately). */
  private socket(): WebSocket | null {
    if (this.ws) return this.ws.readyState === WebSocket.OPEN ? this.ws : null;
    if (performance.now() < this.postUntil) return null;
    let ws: WebSocket;
    try { ws = new WebSocket(`${this.daemonUrl().replace(/^http/, 'ws')}${this.path}`); } catch { this.postUntil = performance.now() + 30_000; return null; }
    ws.binaryType = 'arraybuffer';
    const gen = this.gen;
    let opened = false;
    ws.onopen = () => { opened = true; if (gen === this.gen) this.send(); };
    // never opened: an older TAP, POSTs for a while; dropped after working: open again at the next chunk
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!opened) this.postUntil = performance.now() + 30_000;
    };
    this.ws = ws;
    return null;
  }

  private async start(stream: MediaStream): Promise<void> {
    const gen = ++this.gen;
    this.stream = stream;
    this.rsT = 0;
    this.rsPrev = Array(this.ch).fill(0);
    // 48 kHz where the browser takes a stream at another rate (Chrome); else its own rate, resampled here (Firefox)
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
    mute.gain.value = 0; // pulled by the destination, heard nowhere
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

  /** Interleaved frames at `rate` → 48 kHz, linear, carried across chunks. */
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

  private chunk(b: Float32Array): void {
    if (!b.length) return;
    // the peak: the held one fallen since, or this chunk's if higher
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    const pk = Array.from({ length: this.ch }, (_, c) => (this.held[c] ?? 0) * fall);
    for (let k = 0; k < b.length; k++) { const c = k % this.ch, v = Math.abs(b[k]!); if (v > pk[c]!) pk[c] = v; }
    this.held = pk;
    this.heldAt = performance.now();
    this.wait.push(b);
    this.waitFrames += b.length / this.ch;
    while (this.waitFrames > MAX_WAIT && this.wait.length > 1) this.waitFrames -= this.wait.shift()!.length / this.ch;
    this.send();
  }

  private send(): void {
    if (this.busy || !this.waitFrames || !this.stream) return;
    if (performance.now() < this.quietUntil) { this.wait = []; this.waitFrames = 0; return; }
    const ws = this.socket();
    // opening: the chunks wait (the oldest go past 200 ms)
    if (!ws && this.ws) return;
    const body = new Float32Array(this.waitFrames * this.ch);
    let at = 0;
    for (const b of this.wait) { body.set(b, at); at += b.length; }
    this.wait = [];
    this.waitFrames = 0;
    if (ws) {
      // more than 200 ms not yet gone out: the network can't keep up, this one is dropped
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

/** The page's one tab uplink (the router's CH 2 and the BROWSER rack's WEB BROWSER RECEIVER share it: a tab is sent
 *  once). The first caller's TAP address is the one it sends to. */
let tabOne: TabUplink | null = null;
export function sharedTabUplink(daemonUrl: () => string): TabUplink {
  return (tabOne ??= new TabUplink(daemonUrl));
}
