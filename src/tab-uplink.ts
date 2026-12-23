/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The uplink: the audio of a stream in this page, sent to a named ingest of the Tap.
 *
 * Why: the audio of a shared tab is only in this page (user, 2026-12-09: "i cant seem to route the browser to the other
 * modules"). While a tab is shared, the page sends it to the Tap. There it is the MXL (Media eXchange Layer) flow wbs-flow-browser-tab, as
 * any other input (Browser.WBSps.ca rust/ingest.rs): router outputs, faders, PLACEMENT, meters.
 * Why a separate file: the uplink is one job. web-router.ts uses it for `CH` 2. The Browser faces use it through the
 * shell (src/modules/tab-uplink.ts).
 *
 * - The stream goes into its own AudioContext at 48 kHz (another rate is resampled here), then into an AudioWorklet
 *   (a ScriptProcessor where there is none) that gives 40 milliseconds at a time.
 * - The audio goes as raw little-endian Float32, interleaved L R, in binary messages on one WebSocket to
 *   /api/ingest/browser-tab (user, 2026-12-09: a page of browser-tab 204s, 25 POSTs each second).
 * - A Tap without the socket gets POSTs, one at a time (the page has six connections to the Tap). What comes in
 *   meanwhile waits and goes with the next POST. After 200 milliseconds of wait, the oldest audio goes.
 * - The Tap plays it approximately 80 milliseconds late (its queue: two messages, so that a late one leaves no gap), plus the
 *   network time.
 *
 * Any named ingest of the Tap works in the same way (user, 2026-12-12: "and then another called web browser
 * microphone"; XTM (Ward-Beck XTM console) #83, Browser.WBSps.ca): `path` and `channels` tell which (the microphone: /api/ingest/browser-mic,
 * mono). The page has one tab uplink (sharedTabUplink).
 */

/** The sample rate of the ingest, in hertz. Why: the Tap takes 48 kHz only; other rates are resampled here. */
const RATE = 48000;
/** The frames in each message: 40 milliseconds. Why: the worklet gives 40 milliseconds at a time; the Tap queues two before it plays. */
const CHUNK = 1920;
/** The maximum frames that wait while a POST is out: 200 milliseconds. Why: the delay stays short; the oldest audio goes. */
const LONGEST_WAIT = 9600;
/** The wait after the Tap refused a POST, in milliseconds. Why: a Tap that refuses must not get 25 POSTs each second. */
const BACKOFF_MILLISECONDS = 2000;
/** The ingest path of the shared tab. Why: it is the default path of a TabUplink. */
export const TAB_PATH = '/api/ingest/browser-tab';

/**
 * Gives the source of the worklet for `ch` channels (1: the left and right summed, half each).
 *
 * Why: the worklet gives 40 milliseconds at a time on the audio thread.
 */
const worklet = (channelCount: 1 | 2) => `
class WbsUplink${channelCount} extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(${CHUNK * channelCount}); this.n = 0; }
  process(inputs) {
    const i = inputs[0];
    if (i && i.length) {
      const l = i[0], r = i[1] || i[0];
      for (let k = 0; k < l.length; k++) {
        ${channelCount === 2 ? 'this.b[this.n++] = l[k]; this.b[this.n++] = r[k];' : 'this.b[this.n++] = i[1] ? (l[k] + r[k]) * 0.5 : l[k];'}
        if (this.n === this.b.length) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(${CHUNK * channelCount}); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('wbs-uplink-${channelCount}', WbsUplink${channelCount});
`;

/**
 * Sends the audio of one stream to a named ingest of the Tap.
 *
 * Why: the audio of a shared tab or a microphone is only in this page. The Tap needs it as a flow.
 */
export class TabUplink {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private nodes: AudioNode[] = [];
  private wait: Float32Array[] = [];
  private waitFrames = 0;
  private busy = false;
  private quietUntil = 0;
  /** The carry of the resampler: where the next output frame is (input frames, −1 … 0 = between the last frame and this). */
  private resamplePosition = 0;
  private resamplePrevious: number[] = [0, 0];
  /** The peak of each channel, held and falling (the meters of the BROWSER rack read it). */
  private held: number[] = [];
  private heldAt = 0;
  /** The mean square of each channel, averaged over approximately 300 milliseconds (a VU (Volume Unit)'s time), and its time. */
  private meanSquares: number[] = [];
  private meanSquaresAt = 0;
  /** The socket for the audio (null: not open yet, or POSTs). */
  private webSocket: WebSocket | null = null;
  /** The socket failed: POST until this time. */
  private postUntil = 0;
  /** Increases at each start and stop. A start that still opens when stopped does not continue. */
  private generation = 0;

  /** Makes an uplink to `path` with `ch` channels. Why: the tab uses the defaults; the microphone uses /api/ingest/browser-mic, mono. */
  constructor(private readonly daemonUrl: () => string, private readonly path = TAB_PATH, private readonly channelCount: 1 | 2 = 2) {}

  /** Gives the peak of each channel in dBFS, held and falling approximately 20 decibels each second (−120: nothing). Why: the VUs of the BROWSER rack show it. */
  peakDecibels(): number[] {
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    return Array.from({ length: this.channelCount }, (_, channel) => { const peak = (this.held[channel] ?? 0) * fall; return peak > 1e-6 ? 20 * Math.log10(peak) : -120; });
  }

  /**
   * Gives the VU level of each channel in decibels, as a sine of that level would read: the 300 milliseconds average (RMS (Root Mean Square)) + 3 decibels
   * (−120: nothing). With no chunks it falls with the same 300 milliseconds time.
   *
   * Why: a VU reads the average, not the peak. The needles of the BROWSER rack read peakDecibels before: a peak that jumps
   * at each 40 milliseconds chunk and falls 20 dB/s made them pulse (user, 2026-12-12: "it is just pulsing"). +3 decibels keeps the
   * calibration: a −18 dBFS tone still reads 0 VU.
   */
  vuDecibels(): number[] {
    const decay = Math.exp(-(performance.now() - this.meanSquaresAt) / 300);
    return Array.from({ length: this.channelCount }, (_, channel) => { const meanSquare = (this.meanSquares[channel] ?? 0) * decay * 2; return meanSquare > 1e-12 ? 10 * Math.log10(meanSquare) : -120; });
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
    this.generation++;
    this.stream = null;
    this.nodes.forEach((node) => { try { node.disconnect(); } catch { /* gone */ } });
    this.nodes = [];
    void this.audioContext?.close().catch(() => {});
    this.audioContext = null;
    this.wait = [];
    this.waitFrames = 0;
    this.held = [];
    this.closeSocket();
  }

  /** Closes the socket without its handlers. Why: a closed socket must not set the POST fallback. */
  private closeSocket(): void {
    const webSocket = this.webSocket;
    this.webSocket = null;
    if (webSocket) { webSocket.onclose = null; webSocket.onerror = null; try { webSocket.close(); } catch { /* gone */ } }
  }

  /**
   * Gives the open socket. It opens one when necessary. It gives null while the socket opens, or while POSTs are used (it failed lately).
   *
   * Why: a Tap without the socket (an older Tap) gets POSTs.
   */
  private socket(): WebSocket | null {
    if (this.webSocket) return this.webSocket.readyState === WebSocket.OPEN ? this.webSocket : null;
    if (performance.now() < this.postUntil) return null;
    let webSocket: WebSocket;
    try { webSocket = new WebSocket(`${this.daemonUrl().replace(/^http/, 'ws')}${this.path}`); } catch { this.postUntil = performance.now() + 30_000; return null; }
    webSocket.binaryType = 'arraybuffer';
    const generation = this.generation;
    let opened = false;
    webSocket.onopen = () => { opened = true; if (generation === this.generation) this.send(); };
    // Never opened: an older Tap; use POSTs for some time. Closed after it worked: open again at the next chunk.
    webSocket.onclose = webSocket.onerror = () => {
      if (this.webSocket !== webSocket) return;
      this.webSocket = null;
      if (!opened) this.postUntil = performance.now() + 30_000;
    };
    this.webSocket = webSocket;
    return null;
  }

  /**
   * Opens a context at 48 kHz (or at its own rate, resampled here) and connects the stream to the worklet (or a
   * ScriptProcessor where there is no worklet).
   *
   * Why: the audio must leave in 40 milliseconds chunks of 48 kHz Float32.
   */
  private async start(stream: MediaStream): Promise<void> {
    const generation = ++this.generation;
    this.stream = stream;
    this.resamplePosition = 0;
    this.resamplePrevious = Array(this.channelCount).fill(0);
    // 48 kHz where the browser takes a stream at another rate (Chrome). Else its own rate, resampled here (Firefox).
    let audioContext: AudioContext;
    let source: MediaStreamAudioSourceNode;
    try {
      audioContext = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
      try { source = audioContext.createMediaStreamSource(stream); } catch {
        void audioContext.close();
        audioContext = new AudioContext({ latencyHint: 'interactive' });
        source = audioContext.createMediaStreamSource(stream);
      }
    } catch { return; }
    this.audioContext = audioContext;
    const rate = audioContext.sampleRate;
    const take = (buffer: Float32Array) => { if (generation === this.generation) this.chunk(rate === RATE ? buffer : this.resample(buffer, rate)); };
    const mute = audioContext.createGain();
    mute.gain.value = 0; // The destination pulls the audio, but nobody hears it.
    mute.connect(audioContext.destination);
    let node: AudioNode | null = null;
    if (audioContext.audioWorklet) {
      try {
        const url = URL.createObjectURL(new Blob([worklet(this.channelCount)], { type: 'application/javascript' }));
        try { await audioContext.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        if (generation !== this.generation) return;
        const workletNode = new AudioWorkletNode(audioContext, `wbs-uplink-${this.channelCount}`, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [this.channelCount] });
        workletNode.port.onmessage = (domEvent: MessageEvent<Float32Array>) => take(domEvent.data);
        node = workletNode;
      } catch { node = null; }
    }
    if (generation !== this.generation) return;
    if (!node) {
      const sp = audioContext.createScriptProcessor(2048, 2, 2);
      sp.onaudioprocess = (domEvent) => {
        const two = domEvent.inputBuffer.numberOfChannels > 1;
        const left = domEvent.inputBuffer.getChannelData(0), right = two ? domEvent.inputBuffer.getChannelData(1) : left;
        const buffer = new Float32Array(left.length * this.channelCount);
        if (this.channelCount === 2) for (let index = 0; index < left.length; index++) { buffer[2 * index] = left[index]; buffer[2 * index + 1] = right[index]; }
        else for (let index = 0; index < left.length; index++) buffer[index] = two ? (left[index] + right[index]) * 0.5 : left[index];
        take(buffer);
      };
      node = sp;
    }
    source.connect(node);
    node.connect(mute);
    this.nodes = [source, node, mute];
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  }

  /** Changes interleaved frames at `rate` to 48 kHz, linear, with a carry across chunks. Why: Firefox opens the context at its own rate. */
  private resample(buffer: Float32Array, rate: number): Float32Array {
    const channelCount = this.channelCount, frameCount = buffer.length / channelCount, step = rate / RATE;
    const out: number[] = [];
    let position = this.resamplePosition;
    while (position < frameCount - 1) {
      const index = Math.floor(position), fraction = position - index;
      for (let channel = 0; channel < channelCount; channel++) {
        const previous = index < 0 ? this.resamplePrevious[channel]! : buffer[channelCount * index + channel]!;
        out.push(previous + (buffer[channelCount * (index + 1) + channel]! - previous) * fraction);
      }
      position += step;
    }
    this.resamplePosition = position - frameCount;
    if (frameCount > 0) this.resamplePrevious = Array.from(buffer.subarray(channelCount * (frameCount - 1), channelCount * frameCount));
    return Float32Array.from(out);
  }

  /**
   * Takes one chunk: it updates the held peak, adds the chunk to the wait queue (the oldest go after 200 milliseconds) and sends.
   *
   * Why: the worklet gives a chunk each 40 milliseconds.
   */
  private chunk(buffer: Float32Array): void {
    if (!buffer.length) return;
    // The peak: the held peak after its fall, or the peak of this chunk when it is higher.
    const fall = Math.pow(0.1, (performance.now() - this.heldAt) / 1000);
    const peaks = Array.from({ length: this.channelCount }, (_, channel) => (this.held[channel] ?? 0) * fall);
    for (let decay = 0; decay < buffer.length; decay++) { const channel = decay % this.channelCount, level = Math.abs(buffer[decay]!); if (level > peaks[channel]!) peaks[channel] = level; }
    this.held = peaks;
    this.heldAt = performance.now();
    // The VU average: the mean square of this chunk into the 300 milliseconds average (the chunk's own length as the step).
    const frameCount = buffer.length / this.channelCount, step = 1 - Math.exp(-(frameCount / RATE * 1000) / 300), gap = Math.exp(-Math.max(0, this.heldAt - this.meanSquaresAt - frameCount / RATE * 1000) / 300);
    const squares = new Array<number>(this.channelCount).fill(0);
    for (let decay = 0; decay < buffer.length; decay++) squares[decay % this.channelCount]! += buffer[decay]! * buffer[decay]!;
    this.meanSquares = squares.map((level, channel) => (this.meanSquares[channel] ?? 0) * gap * (1 - step) + (level / frameCount) * step);
    this.meanSquaresAt = this.heldAt;
    this.wait.push(buffer);
    this.waitFrames += buffer.length / this.channelCount;
    while (this.waitFrames > LONGEST_WAIT && this.wait.length > 1) this.waitFrames -= this.wait.shift()!.length / this.channelCount;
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
    const webSocket = this.socket();
    // The socket opens: the chunks wait (the oldest go after 200 milliseconds).
    if (!webSocket && this.webSocket) return;
    const body = new Float32Array(this.waitFrames * this.channelCount);
    let at = 0;
    for (const buffer of this.wait) { body.set(buffer, at); at += buffer.length; }
    this.wait = [];
    this.waitFrames = 0;
    if (webSocket) {
      // More than 200 milliseconds did not go out yet: the network is too slow, so this chunk is dropped.
      if (webSocket.bufferedAmount < LONGEST_WAIT * 4 * this.channelCount) webSocket.send(body);
      return;
    }
    this.busy = true;
    fetch(`${this.daemonUrl()}${this.path}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body, cache: 'no-store' })
      .then((response) => { if (!response.ok) this.quietUntil = performance.now() + BACKOFF_MILLISECONDS; })
      .catch(() => { this.quietUntil = performance.now() + BACKOFF_MILLISECONDS; })
      .finally(() => { this.busy = false; if (this.waitFrames >= CHUNK) this.send(); });
  }
}

/** The one tab uplink of the page. Why: a tab is sent one time only. */
let tabOne: TabUplink | null = null;
/**
 * Gives the one tab uplink of the page. The address of the first caller's Tap is the address that it sends to.
 *
 * Why: the `CH` 2 of the router and the WEB BROWSER RECEIVER of the BROWSER rack share it, so that a tab is never sent two times.
 */
export function sharedTabUplink(daemonUrl: () => string): TabUplink {
  return (tabOne ??= new TabUplink(daemonUrl));
}
