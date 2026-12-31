/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 1 of 10: what the router knows: its state, which routes are possible and what each input and output is called.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: MXL (Media eXchange Layer), VU (Volume Unit), SDP (Session Description Protocol).
 */

import { onState } from '../../../src/state/statebase';
import { refill } from '../../../src/modules/masking-tape';
import { type BrowserTabInformation, DEFAULT_BITBUDDY_SETTINGS, DEFAULT_POD33_SETTINGS, type BitBuddySettings, type Pod33Settings, type WebRouterAudio } from '../types';
import { INPUTS, OUTPUTS, MXL_FLOW, OUT_SPEAKERS, OUT_CUE, OUT_REPEATER, OUT_POD33, OUT_POD33_LOW, OUT_BITS, OUT_NET_LOOP, OUT_MOIP_LOOP, IN_POD33, POD33_OUTPUTS, IN_BITBUDDY, IN_TAB, IN_SOUNDCARD, isPod33Row, isReceiverRow, OUT_ROUTER, ROUTER_OUTPUTS, isRouterColumn, ROW_FLOW } from '../kit';
import { sharedTabUplink } from '../tab-uplink';
import { PRESETS, cloneMatrix } from '../presets';
import type { Ams81 } from '../ams81';
import type { ReceiverStream } from '../receiver';
import { outTapes } from '../output-module';
import { HardwareOutputs } from '../hw-outputs';
import { Receive8 } from '../rx8';
import { POD_ON_KEY } from './constants';

/** The router up to here: what the router knows: its state, which routes are possible and what each input and output is called. Why: see the top of this file. */
export abstract class RouterState {
  protected audio!: WebRouterAudio | null;

  protected daemonUrl!: string;

  protected hardware: HardwareOutputs | null = null;

  protected onFlowHint?: (flowId: string) => void;

  protected onOpenFlow?: (flowId: string) => void;

  protected onOpenReceivers?: () => void;

  protected onMeterInput?: (meter: number, input: number) => void;

  protected onPlayFlow?: (flowId: string) => void;

  /** Streams the TAP has heard announced, offered on channel 8 (the receiver lines). */
  announcedStreams: ReceiverStream[] = [];

  /** Every MXL audio flow in every domain (nested ones too), offered as well. */
  mxlStreams: ReceiverStream[] = [];

  /** The point on the meters (GET /api/testpoint), as `kind|ref`. */
  protected meterPoint = '';

  /**
   * Gives all streams: the announced ones and the MXL flows. Why: the pickers and the feedback check use all streams.
   */
  protected allStreams(): ReceiverStream[] { return [...this.announcedStreams, ...this.mxlStreams]; }

  /**
   * A stream's name: its RX-8 alias (user, 2026-12-06: "receive name, then new alias"), else the name it came with
   *
   * Why: the router names a stream by the alias that the user gave it.
   */
  protected streamName(reference: string): string | undefined { return this.eightReceivers?.aliasOf(reference) || this.allStreams().find((stream) => stream.id === reference)?.name; }

  /** What each receiver row is set to (stream id) and the TAP's word on it. */
  receiverChoice: Record<number, string> = {};

  receiverStatus: Record<number, { active: boolean; kind?: string; status?: string; error?: string | null; hint?: string | null; source?: string; reference?: string; channels?: number; labels?: string[] }> = {};

  /** The AMS-81 of each receiver line (rx1 … rx16) as GET /api/ams81 gave it. Why: each RX-n has its AMS-81 beside it. */
  protected ams81: Record<string, Ams81> = {};

  /** Where a switched-off channel's fader and pan were (`slot|preset|ch`), so `CH ON` brings it back as it was. */
  protected amsMemory: Record<string, { level: number; pan: number }> = {};

  protected receiverKey = '';

  /** Rows = inputs, columns = outputs. Soundcard is kept off the speakers to avoid feedback. */
  matrix: boolean[][] = cloneMatrix(PRESETS.broadcast.matrix);

  /** Speakers and Cue/HP start muted so nothing the page hears loops back out of it. */
  outMutes: boolean[] = OUTPUTS.map((_, outputIndex) => outputIndex === OUT_SPEAKERS || outputIndex === OUT_CUE);

  outDims: boolean[] = new Array(OUTPUTS.length).fill(false);

  /** Speaker (hardware output 1) level 0…1: the strip's fader, shared with Settings → Monitor Volume. */
  speakerLevel = 0.7;

  activeInput = 1; // Browser Tab

  /** Router input on each meter INPUT button (1-4), or null when it plays something else. */
  meterInputs: (number | null)[] = [0, 1, 2, 3];

  pod33Configuration: Pod33Settings = { ...DEFAULT_POD33_SETTINGS };

  /**
   * The POD-33's four rear AES (Audio Engineering Society) outputs (channel 3-6), each with its own frequency, level and
   * channel / phase; the reference lock is the unit's, shared. pod33Configuration is the output
   * being played (pod33Out).
   */
  pod33Outputs: Pick<Pod33Settings, 'freq' | 'freqR' | 'levelDb' | 'channelMode' | 'beep' | 'beepLeft' | 'pps' | 'identity'>[] = Array.from({ length: POD33_OUTPUTS }, () => ({
    freq: DEFAULT_POD33_SETTINGS.freq, levelDb: DEFAULT_POD33_SETTINGS.levelDb, channelMode: DEFAULT_POD33_SETTINGS.channelMode,
  }));

  pod33Out = 0;

  bitBuddyConfiguration: BitBuddySettings = { ...DEFAULT_BITBUDDY_SETTINGS };

  /**
   * Each reference its own generator, on or off by itself (user, 2026-12-09: "none of these should work in partnership with
   * one another", "they should start on"): all four on until switched off, kept in this browser.
   */
  pod33On: boolean[] = (() => {
    try { const saved = JSON.parse(localStorage.getItem(POD_ON_KEY) || 'null'); if (Array.isArray(saved) && saved.length === POD33_OUTPUTS) return saved.map(Boolean); } catch { /* private window */ }
    return Array.from({ length: POD33_OUTPUTS }, () => true);
  })();

  /** any reference on (the reference lock, the Bit Spitter's `EXT`) */
  get pod33Engaged(): boolean { return this.pod33On.some(Boolean); }

  /** MXL 3 transmits POD-33 400 hertz or 100 hertz. */
  pod33LowHertz: 400 | 100 = 400;

  bitBuddyEngaged = false;

  /**
   * The Bit Buddy (M452S) has one home: the TAP daemon. While it answers, the daemon is the only
   * generator and its state is the shared control every page reflects; the browser generator
   * only plays when no daemon is reachable.
   */
  protected daemonOnline = false;

  protected daemonTimer: number | null = null;

  protected bbIdle = 0;

  /** the transmitter names this page last gave the TAP */
  protected sentNames = new Map<string, string>();

  /** Last local Bit Buddy change: polls just after it may predate the daemon applying it. */
  protected bbLocalAt = 0;

  protected needles: { inputLeft: Element[]; inputRight: Element[]; inputPhase: Element[]; mirrorLeft: Element[]; mirrorRight: Element[]; mirrorPhase: Element[]; outputLeft: Element[]; outputRight: Element[]; outputPhase: Element[] } = { inputLeft: [], inputRight: [], inputPhase: [], mirrorLeft: [], mirrorRight: [], mirrorPhase: [], outputLeft: [], outputRight: [], outputPhase: [] };

  protected built = false;

  protected kickTimers: number[] = [];

  /** Each output's last meter reading [L, R] in VU decibels (the hardware tab shows hardware output 1 / hardware output 2). */
  protected outputDecibels: [number, number][] = [];

  /** Own tabs, mounted by the host: the receivers (Network, MoIP) and the hardware grid. */
  protected receiversElement: HTMLElement | null = null;

  protected hardwareElement: HTMLElement | null = null;

  protected tabKey = '';

  protected wasExternal = false;

  /** the tab's origin, rate and level as a line under its name: gone (user, 2026-12-04: "a mouse over detail", keep the screen clean); the strip's title carries it */
  protected tabInformationElement: Element | null = null;

  protected tabPeak = -120;

  protected listeners = new Set<(router: this) => void>();

  protected wireObserver: ResizeObserver | null = null;

  protected cueOn = false;

  protected receiverStartedAt: Record<number, number> = {};

  /** Each input's own level (VU decibels L, R), heard all the time: TAP flows and the sound card. */
  protected sourceDecibels: Record<number, [number, number]> = {};

  /** Every channel a row's stream carries (dBFS RMS (Root Mean Square) → VU), when it has more than two: the Network and MoIP
   *  receivers' streams before the AMS-81 folds them (think 5.1 / N channels, user 2026-12-03) */
  protected sourceChannels: Record<number, number[]> = {};

  protected sourcesPolledAt = 0;

  protected sourcesBusy = false;

  protected soundCardProbe: { context: AudioContext; analysers: AnalyserNode[]; stream: MediaStream; id: string } | null = null;

  protected soundCardSamples = new Float32Array(2048);

  protected scOpening = false;

  protected scDenied = false;

  /** Channel 1: the sound card input it plays ('' = the default input), remembered per browser. */
  scDevice = '';

  protected scInputs: { id: string; label: string }[] = [];

  protected wireFrame = 0;

  /** The API (Application Programming Interface) card's resolver is registered once, however often the router is mounted again. */
  protected apiHover = false;

  /** True after start(). Why: start() and mount() run its work one time. */
  protected started = false;

  /** Sets the audio engine of the page. Why: the host can make the audio engine after the router. */
  setAudio(audio: WebRouterAudio | null): void {
    this.audio = audio;
  }

  /**
   * Can `row` reach output `col`? Without the TAP the router is only the tab and the sound card to the meters and
   * speakers: no generators, receivers, cue bus or transmitters, and nothing passes through the router. With it, the
   * transmitters take only their own source.
   *
   * Why: the grid shows a key only for a possible route.
   */
  canRoute(row: number, column: number): boolean {
    if (!this.daemonOnline && (row >= IN_POD33 || column >= OUT_CUE)) return false;
    if (this.feedback(row, column)) return false;
    if (column === OUT_POD33 || column === OUT_POD33_LOW) return isPod33Row(row);
    if (column === OUT_BITS) return row === IN_BITBUDDY;
    if (column === OUT_NET_LOOP || column === OUT_MOIP_LOOP) return row === (column === OUT_NET_LOOP ? 7 : 8); // each loop out takes its own receiver
    // the router's own outputs take what the TAP has as a flow (the tab too: the page sends it, tab-uplink.ts), from a TAP that has them
    if (isRouterColumn(column)) return this.routerOnline && ROW_FLOW(row) !== null;
    return true;
  }

  /**
   * A source may go to any number of outputs, but never back into itself: a sound card input that is a monitor /
   * loopback of the outputs cannot feed hardware output 1 / hardware output 2, and a receiver listening to the TAP's own stream cannot go out
   * again on the Repeater (any other received stream can).
   *
   * Why: a feedback loop must not be possible.
   */
  protected feedback(row: number, column: number): boolean {
    if (row === IN_SOUNDCARD && (column === OUT_SPEAKERS || column === OUT_CUE)) {
      const label = this.scInputs.find((device) => device.id === this.scDevice)?.label ?? '';
      if (/monitor of|loopback|ward-beck tap/i.test(label)) return true;
    }
    if (isReceiverRow(row) && (column === OUT_REPEATER || column === OUT_NET_LOOP || column === OUT_MOIP_LOOP)) {
      const reference = this.receiverChoice[row] ?? '';
      const stream = this.allStreams().find((candidate) => candidate.id === reference);
      const own = new Set(Object.values(this.tapTransmitters).map((transmitter) => transmitter.address));
      if ((stream && own.has(stream.address)) || /ward-beck|wbs-flow|master bus/i.test(stream?.name ?? reference)) return true;
    }
    return false;
  }

  /** The TAP has the router's outputs (/api/router answered) */
  protected routerOnline = false;

  /** What the TAP patches into each router output (the first input's flow), as it last said */
  protected routerTap: (string | null)[] = Array(ROUTER_OUTPUTS).fill(null);

  /** The shared tab, sent to the TAP whenever it is shared (user, 2026-12-09: "i cant seem to route the browser to the
   *  other modules"; then "i see the signal … in the router.... but I cant put it on the console and the metering"):
   *  there it is the flow wbs-flow-browser-tab that router outputs, fader channels, PLACEMENT positions and meters
   *  all take, so it goes whatever picks it (sharing is the user's own act). Unshared or no TAP: nothing sent.
   *  Checked on each route and every tick of the daemon timer, on screen or not. */
  protected tabUplink = sharedTabUplink(() => this.daemonUrl);

  /** The TAP's AES67 transmitters by flow: the name it announces (null: an older TAP that takes no
   *  names) and the multicast address it sends to. */
  protected tapTransmitters: Record<string, { name: string | null; address: string }> = {};

  /** Each input's alias (the M498's yellow screens, 8 characters; '' = not named): its name everywhere. */
  inAlias: string[] = INPUTS.map(() => '');

  /**
   * Router output `outputNumber` (1 … 12) by what it makes (user, 2026-12-09: "the outputs of these POD (Ward-Beck POD (the POD-22 / POD-33 consoles)) 22 should show up in the
   * list", "since they are a decision they generate something"): its POD02 module and what is routed into it, for example
   * `"POD02 RTR 5 · REF 1 1kHz -18"`; nothing routed: `"POD02 RTR 5"`; written on its masking tape: what the tape says.
   *
   * Why: other lists show what each output makes.
   */
  routerOutLabel(outputNumber: number): string {
    const column = OUT_ROUTER + outputNumber - 1;
    // its masking tape is its name (user, 2026-12-09: "all these should have names... this is what the masking tape shall be")
    const tape = (outTapes.text[`out${column}`] ?? '').trim();
    if (tape) return tape;
    const row = this.matrix.findIndex((matrixRow) => matrixRow[column]);
    const what = row >= 0 ? this.sourceName(row) : '';
    return `POD02 RTR ${outputNumber}${what ? ` · ${what}` : ''}`;
  }

  /**
   * Input `row`'s name: its alias, else the input's own name. Why: the router, the keys and the transmitters show this
   * name.
   */
  inputName(row: number): string {
    return this.inAlias[row] || INPUTS[row]?.name || '';
  }

  /**
   * What feeds router input `row`, by name: its alias, else the shared tab's title, the tone and level, the stream.
   *
   * Why: the screens tell what feeds each input.
   */
  protected sourceName(row: number): string {
    if (this.inAlias[row]) return this.inAlias[row];
    const hertzText = (frequency: number) => (frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`);
    if (row === IN_SOUNDCARD) {
      const label = this.scInputs.find((device) => device.id === this.scDevice)?.label;
      return label ? label.replace(/^monitor of /i, '') : INPUTS[row].name;
    }
    if (row === IN_TAB) return this.tabInformation?.title || INPUTS[row].name;
    if (isPod33Row(row)) {
      const output = this.pod33Outputs[row - IN_POD33];
      const frequencyText = !output.freq ? 'silence' : output.freqR && output.freqR !== output.freq ? `${hertzText(output.freq)}/${hertzText(output.freqR)}` : hertzText(output.freq);
      return `${INPUTS[row].name} ${frequencyText}${output.freq && output.levelDb > -100 ? ` ${output.levelDb} dBFS` : ''}`;
    }
    if (row === IN_BITBUDDY) {
      const bitBuddy = this.bitBuddyConfiguration;
      const what = bitBuddy.pattern === 'tone' ? hertzText(bitBuddy.tone) : bitBuddy.pattern === 'file' ? (bitBuddy.fileName || 'file') : bitBuddy.pattern;
      return `Bit Spitter ${what}`;
    }
    if (isReceiverRow(row)) {
      const reference = this.receiverChoice[row] ?? '';
      return this.streamName(reference) || INPUTS[row].name;
    }
    return INPUTS[row].name;
  }

  /**
   * Each transmitter's name, inherited from what is routed into it (else what it carries).
   *
   * Why: each transmitter announces a name that tells what it carries.
   */
  transmitterNames(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [columnKey, flow] of Object.entries(MXL_FLOW)) {
      const column = +columnKey;
      const rows = INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => this.matrix[rowIndex][column] && this.canRoute(rowIndex, column));
      const fallback = column === OUT_POD33_LOW ? `POD-33 ${this.pod33LowHertz} Hz` : column === OUT_BITS ? this.sourceName(IN_BITBUDDY) : OUTPUTS[column].name;
      let name = rows.length ? rows.map((rowIndex) => this.sourceName(rowIndex)).join(' + ') : fallback;
      if (column === OUT_POD33_LOW && rows.length) name = `${INPUTS[rows[0]].name} ${this.pod33LowHertz} Hz`;
      out[flow] = name.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 64);
    }
    return out;
  }

  /**
   * What is routed into each transmitter's flow, input by input ("Browser Tab: <tab title>"), for its SDP i=.
   *
   * Why: the SDP of each transmitter tells what feeds it.
   */
  routedFrom(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [columnKey, flow] of Object.entries(MXL_FLOW)) {
      const column = +columnKey;
      out[flow] = INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => this.matrix[rowIndex][column] && this.canRoute(rowIndex, column)).map((rowIndex) => this.routedName(rowIndex));
    }
    return out;
  }

  /**
   * An input as a transmitter's routed_from lists it ("Browser Tab: <tab title>"). Why: routedFrom lists each input by
   * this name.
   */
  protected routedName(rowIndex: number): string {
    const what = this.sourceName(rowIndex);
    return what && what !== INPUTS[rowIndex].name ? `${INPUTS[rowIndex].name}: ${what}` : INPUTS[rowIndex].name;
  }

  protected sentRoutedFrom = '';

  protected inPickKey = '';

  /** the channel-bar boxes, found again only when the router's markup changed (not every frame: 2026-12-10, a page
   *  too busy to read the TAP's flow) */
  protected channelBoxes: HTMLElement[] = [];

  /** the crosspoint keys, likewise */
  protected crosspointKeys: HTMLElement[] = [];

  /** The transmitters' names and routed-from, one POST at a time (user, 2026-12-09: "no tap for a few seconds"): each
   *  re-announces its SDP (about 0.2 s in the TAP), and twenty at once held all six of the page's connections to the TAP */
  private aesChain: Promise<unknown> = Promise.resolve();

  /**
   * Sends one POST /api/aes67 after the one before it. Why: many POSTs at one time held all connections of the page to
   * the Tap (see `aesChain`).
   */
  protected postAes(body: unknown): void {
    this.aesChain = this.aesChain.then(() => fetch(`${this.daemonUrl}/api/aes67`, {
      // flow: '': the answer carries no transmitter. It is not read, and all of them are about 330 kilobytes (XTM#42).
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(body as object), flow: '' }),
    }).catch(() => {}));
  }

  /**
   * Sends a JSON (JavaScript Object Notation) POST to the Tap and ignores the reply. Why: the router sends many controls to the Tap; a fault is not
   * shown.
   */
  protected post(path: string, body?: unknown): void {
    fetch(`${this.daemonUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {});
  }

  /** Resumes the audio context. Why: a browser starts the audio context suspended until a hand acts. */
  protected resumeAudio(): void {
    const context = this.audio?.audioContext;
    if (context && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Gives the speaker gain: the level, −20 decibels when dimmed. Why: the speakers use the level and the dim together. */
  protected monitorGain(): number {
    return this.speakerLevel * (this.outDims[OUT_SPEAKERS] ? 0.1 : 1);
  }

  // ── FALL BACK WHEN SILENT (user, 2026-12-09): per output a second input, taken while its own is silent ──────────
  /** output → its fall-back input (kept in this browser) */
  protected fallback: Record<number, number> = (() => { try { return JSON.parse(localStorage.getItem('wr.fallback') || '{}'); } catch { return {}; } })();

  /** the router's picks and names changed in another window (the statebase): read again, drawn again */
  private stateHooked = onState((key) => key.startsWith('wr.') || key.startsWith('xtm.router'), () => {
    refill(this.fallback as Record<string, unknown>, 'wr.fallback');
    if (this.built) this.refresh();
  });

  /** output → the input it fell back from (on its fall-back now) */
  protected onFallback = new Map<number, number>();

  /** output → since when its input has been silent (or, on fall-back, back) */
  protected fallbackSince = new Map<number, number>();

  /** The route changes that a hand made, newest last: the output, what fed it before and after (-1: nothing). Why:
   *  Control+Z (⌘Z) and the UNDO key take them back one at a time (XTM (Ward-Beck XTM console) issue 321). */
  protected undoSteps: { column: number; before: number; after: number }[] = [];

  protected scWatch = false;

  /**
   * SAMPLE RATE = `EXT` (the M452S, as the ABS-1 does) locks to an AES reference. In XTM the reference is the POD-33 DARS (Digital Audio Reference Signal) generator: engaged at a
   * rate the CS8412 accepts (30-50 kilohertz).
   *
   * Why: `EXT` needs a reference to lock to.
   */
  get externalReferenceLocked(): boolean {
    return this.pod33Engaged && this.pod33Configuration.refClock !== 'int96';
  }

  /**
   * Subscribe to state changes (routing, generators, mutes). Returns an unsubscribe function.
   *
   * Why: the panels of the host follow the router.
   */
  onChange(listener: (router: this) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * True while an MXL flow picked elsewhere (Data view) is the meter source instead of a router input.
   *
   * Why: the router must not light an input that does not play.
   */
  get externalSource(): boolean {
    const own = this.inputIsFlow && (this.audio as any)?.mxlFeed?.flowId === 'wbs-flow-master-stereo';
    return this.audio?.sourceType === 'mxl' && !isReceiverRow(this.activeInput) && !own;
  }

  /** The meter reads the TAP's master bus as Soundcard In (only while that flow is the one metered). */
  protected inputIsFlow = false;

  /**
   * Tells if input `i` has signal now: it plays, or it is a reference or the Bit Spitter that runs.
   *
   * Why: a live input glows (if it glows it goes).
   */
  protected isInputLive(rowIndex: number): boolean {
    return (rowIndex === this.activeInput && !this.externalSource) || (isPod33Row(rowIndex) && this.pod33On[rowIndex - IN_POD33]) || (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged);
  }

  /**
   * The shared tab behind channel 2 (from the audio engine), or null when nothing is shared.
   *
   * Why: the strip of channel 2 names the tab.
   */
  get tabInformation(): BrowserTabInformation | null {
    const information = this.audio?.tabInformation;
    return information && information.live ? information : null;
  }

  /** Channel 2 keeps listening to the shared tab while another input plays (the share stays open). */
  protected tabProbe: { context: AudioContext; analysers: AnalyserNode[]; stream: MediaStream } | null = null;

  /** The level of each input, left and right, dBVU, as the meters show it. */
  protected inputDecibels: [number, number][] = [];

  // Declared here, made in a later part of the router.
  protected abstract readonly eightReceivers: Receive8;
  abstract refresh(): void;
}
