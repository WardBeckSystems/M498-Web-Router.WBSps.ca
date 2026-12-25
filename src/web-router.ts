/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router: the browser routing console of Ward-Beck Systems.
 *
 * What: one grid. Each input row starts with its strip (name · level · VU (Volume Unit) meter · always listening, click to play), and its
 * crosspoints follow. Each output module has its name, VU, level and −20 decibels. A crosspoint is the mute: there are no
 * separate mute or "to speakers" keys. 8 inputs × 16 outputs (`MTR` 1-4, `RTR` 1-12). Channel 8 is the receiver: the Tap joins
 * the chosen network stream (AES67 / RAVENNA (RAVENNA audio-over-IP technology) / SAP (Session Announcement Protocol), a receiver line) into its own MXL (Media eXchange Layer) ring.
 *
 * The router keeps the state of the POD-33 and M452S generators (channel 3 / channel 4 engage them), but not their control
 * panels: a host can make those with setPod33 / setPod33Config / setBitBuddy / setBitBuddyConfig / onChange.
 *
 * Why this file: it holds the WebRouter class, the state of the whole router. The markup of the modules (m498.ts,
 * output-module.ts, receiver.ts, rx8.ts, ams81.ts, hw-outputs.ts), the presets (presets.ts) and the data (kit.ts,
 * types.ts) are in their own files. The XTM (Ward-Beck XTM console) (src/) and the demo (demo/main.ts) use it through index.ts.
 */

import { onState } from '../../src/state/statebase';
import { refill } from '../../src/modules/masking-tape';
import {
  type BrowserTabInfo,
  DEFAULT_BITBUDDY_CONFIG,
  DEFAULT_POD33_CONFIG,
  type BitBuddyConfig,
  type Pod33Config,
  type RouterChannel,
  type WebRouterAudio,
  type WebRouterLevels,
  type WebRouterOptions,
} from './types';
import { clampDecibels, renderSquareMeterPair, squareAngle, SQUARE_PIVOT } from './vu-meter';
import { installKnobDefs } from '../../src/modules/insert-rack';
import { setDotName, setDotAlarm, clearDotAlarm } from '../../src/views/xtm/lib/dot-name';
import { registerApiHover, type ApiTarget } from '../../src/app/api-hover';
import { shownEvery, shownFrames, isShown } from '../../src/modules/visible-loop';
import type { RouterLink } from './types';
import { onTapLink } from '../../src/core/local-network';
import {
  INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW, METERS, NAME_COLUMNS, FAN_COLUMNS, OUT_SPEAKERS, OUT_CUE, GRID_COLUMNS, RACK_COLS, PAIR_SIDE,
  OUT_REPEATER, OUT_POD33, OUT_POD33_LOW, OUT_BITS, OUT_NET_LOOP, OUT_MOIP_LOOP, IN_POD33, POD33_OUTPUTS, IN_BITBUDDY, IN_TAB,
  IN_SOUNDCARD, SPEAKERS, isPod33Row, isReceiverRow, OUT_ROUTER, ROUTER_OUTPUTS, isRouterColumn, ROW_FLOW, ROW_RECEIVER, saveRowReceiver, TAB_FLOW,
} from './kit';
import { sharedTabUplink } from './tab-uplink';
import { PRESETS, cloneMatrix } from './presets';
import { tapBase } from '../../src/core/tap-base';
import { footLine } from '../../src/app/foot-line';
import { gridKeys, keepGridFocus } from './grid-keys';
/** The receivers tab's one AMS-81: channel 8 (Network) */
const RECEIVER_AMS_ROW = 7;
/** The most route changes that undo keeps. Why: enough for one patching session, and the list cannot grow without end. */
const UNDO_STEPS = 20;
import { type Ams81, wireAms81, renderAms81, amsApiOf } from './ams81';
import { type ReceiverStream, shortAge, receiverPickerHtml, showMoreStreams, mxlListed } from './receiver';
import { M498_TOP, M498_FOOT, model498Cells, setWhat, fanScreens, meterFace } from './m498';
import { outputTop, outputFoot, crosspointCells, outputCell, outTapes } from './output-module';
import { chinClick } from '../../src/modules/masking-tape';
import { boardSource, type Extra, type Held } from '../../src/modules/board-parts';
import { HardwareOutputs, HARDWARE_OUTPUT_MODULE } from './hw-outputs';
import { Receive8, receiveModules, renderAlias, askAlias } from './rx8';

/**
 * The localStorage key of the aliases of the M498 inputs (src/app/input-assign.ts reads the same key).
 *
 * Why: the M498 inputs and the INPUT captions of the XTM read the same key.
 */
const IN_ALIAS_KEY = 'wr.inAlias';
/**
 * The frequencies that a POD-33 reference can play from its selector, hertz (0 = silence).
 *
 * Why: the POD-33 reference selector offers these.
 */
const POD_FREQUENCIES = [1000, 400, 100, 10000, 0];
/** The patterns of the Bit Spitter on its selector. Why: the Bit Spitter selector offers these. */
const BIT_PATTERNS: [BitBuddyConfig['pattern'], string][] = [['sweep', 'Sweep 20-20k'], ['tone', 'Tone'], ['pink', 'Pink noise'], ['white', 'White noise'], ['brown', 'Brown noise'], ['walk1s', 'Walking 1s'], ['prbs', 'PRBS'], ['minmax', 'Min / max'], ['file', 'File']];

export { INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW } from './kit';
export type { ReceiverStream } from './receiver';

/** The MXL flow of the master bus of the Tap. Why: the meters read this flow when no generator plays. */
const FLOW_MASTER = 'wbs-flow-master-stereo';
/** The MXL flow of reference 1 of the POD-33. Why: reference 1 sends on this flow. */
const FLOW_TONE = 'wbs-flow-ref-tone';
/**
 * Gives the flow of reference n in the Tap (reference 1 wbs-flow-ref-tone, reference 2 … 4 wbs-flow-ref-tone-2 … -4).
 *
 * Why: each reference has its own flow.
 */
const referenceFlow = (referenceIndex: number) => (referenceIndex ? `${FLOW_TONE}-${referenceIndex + 1}` : FLOW_TONE);
/** The localStorage key of the on / off state of the references. Why: the references stay on or off after a reload. */
const POD_ON_KEY = 'wr.pod33.on';
/** The MXL flow of the Bit Spitter. Why: the meters read this flow while the Bit Spitter plays. */
const FLOW_BITS = 'wbs-flow-bit-spitter';

/**
 * The router: 8 inputs × 16 outputs, its generators (POD-33, Bit Spitter), its receivers, its meters and its wires.
 *
 * Why: the XTM, its tabs and its other modules use one router object for all routing state.
 */
export class WebRouter {
  readonly container: HTMLElement;
  private audio: WebRouterAudio | null;
  private daemonUrl: string;
  private hardware: HardwareOutputs | null = null;
  private onFlowHint?: (flowId: string) => void;
  private onOpenFlow?: (flowId: string) => void;
  private onOpenReceivers?: () => void;
  private onMeterInput?: (meter: number, input: number) => void;
  private onPlayFlow?: (flowId: string) => void;
  /** Streams the TAP has heard announced, offered on channel 8 (the receiver lines). */
  announcedStreams: ReceiverStream[] = [];
  /** Every MXL audio flow in every domain (nested ones too), offered as well. */
  mxlStreams: ReceiverStream[] = [];
  /** The point on the meters (GET /api/testpoint), as `kind|ref`. */
  private meterPoint = '';
  /**
   * Gives all streams: the announced ones and the MXL flows. Why: the pickers and the feedback check use all streams.
   */
  private allStreams(): ReceiverStream[] { return [...this.announcedStreams, ...this.mxlStreams]; }
  /**
   * A stream's name: its RX-8 alias (user, 2026-12-06: "receive name, then new alias"), else the name it came with
   *
   * Why: the router names a stream by the alias that the user gave it.
   */
  private streamName(reference: string): string | undefined { return this.eightReceivers?.aliasOf(reference) || this.allStreams().find((stream) => stream.id === reference)?.name; }
  /** What each receiver row is set to (stream id) and the TAP's word on it. */
  receiverChoice: Record<number, string> = {};
  receiverStatus: Record<number, { active: boolean; kind?: string; status?: string; error?: string | null; hint?: string | null; source?: string; reference?: string; channels?: number; labels?: string[] }> = {};
  /** The AMS-81 of each receiver line (rx1 … rx16) as GET /api/ams81 gave it. Why: each RX-n has its AMS-81 beside it. */
  private ams81: Record<string, Ams81> = {};
  /** Where a switched-off channel's fader and pan were (`slot|preset|ch`), so `CH ON` brings it back as it was. */
  private amsMemory: Record<string, { level: number; pan: number }> = {};
  private receiverKey = '';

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

  pod33Config: Pod33Config = { ...DEFAULT_POD33_CONFIG };
  /**
   * The POD-33's four rear AES (Audio Engineering Society) outputs (channel 3-6), each with its own frequency, level and
   * channel / phase; the reference lock is the unit's, shared. pod33Config is the output
   * being played (pod33Out).
   */
  pod33Outputs: Pick<Pod33Config, 'freq' | 'freqR' | 'levelDb' | 'channelMode' | 'beep' | 'beepLeft' | 'pps'>[] = Array.from({ length: POD33_OUTPUTS }, () => ({
    freq: DEFAULT_POD33_CONFIG.freq, levelDb: DEFAULT_POD33_CONFIG.levelDb, channelMode: DEFAULT_POD33_CONFIG.channelMode,
  }));
  pod33Out = 0;
  bitBuddyConfig: BitBuddyConfig = { ...DEFAULT_BITBUDDY_CONFIG };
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
  private daemonOnline = false;
  private daemonTimer: number | null = null;
  private bbIdle = 0;
  /** the transmitter names this page last gave the TAP */
  private sentNames = new Map<string, string>();
  /** Last local Bit Buddy change: polls just after it may predate the daemon applying it. */
  private bbLocalAt = 0;

  private needles: { inputLeft: Element[]; inputRight: Element[]; inputPhase: Element[]; mirrorLeft: Element[]; mirrorRight: Element[]; mirrorPhase: Element[]; outputLeft: Element[]; outputRight: Element[]; outputPhase: Element[] } = { inputLeft: [], inputRight: [], inputPhase: [], mirrorLeft: [], mirrorRight: [], mirrorPhase: [], outputLeft: [], outputRight: [], outputPhase: [] };
  private built = false;
  private kickTimers: number[] = [];
  /** Each output's last meter reading [L, R] in VU decibels (the hardware tab shows hardware output 1 / hardware output 2). */
  private outputDecibels: [number, number][] = [];
  /** Own tabs, mounted by the host: the receivers (Network, MoIP) and the hardware grid. */
  private receiversElement: HTMLElement | null = null;
  /** The RX-8 (eight receivers, folded and sent in the background), first in the receivers tab */
  private eightReceivers: Receive8 | null = null;
  private hardwareElement: HTMLElement | null = null;
  private tabKey = '';
  private wasExternal = false;
  /** the tab's origin, rate and level as a line under its name: gone (user, 2026-12-04: "a mouse over detail", keep the screen clean); the strip's title carries it */
  private tabInformationElement: Element | null = null;
  private tabPeak = -120;
  private listeners = new Set<(router: WebRouter) => void>();
  private wireObserver: ResizeObserver | null = null;
  private cueOn = false;
  private receiverStartedAt: Record<number, number> = {};
  /** Each input's own level (VU decibels L, R), heard all the time: TAP flows and the sound card. */
  private sourceDecibels: Record<number, [number, number]> = {};
  /** Every channel a row's stream carries (dBFS RMS (Root Mean Square) → VU), when it has more than two: the Network and MoIP
   *  receivers' streams before the AMS-81 folds them (think 5.1 / N channels, user 2026-12-03) */
  private sourceChannels: Record<number, number[]> = {};
  private sourcesPolledAt = 0;
  private sourcesBusy = false;
  private soundCardProbe: { context: AudioContext; analysers: AnalyserNode[]; stream: MediaStream; id: string } | null = null;
  private soundCardSamples = new Float32Array(2048);
  private scOpening = false;
  private scDenied = false;
  /** Channel 1: the sound card input it plays ('' = the default input), remembered per browser. */
  scDevice = '';
  private scInputs: { id: string; label: string }[] = [];
  private wireFrame = 0;
  /** The API (Application Programming Interface) card's resolver is registered once, however often the router is mounted again. */
  private apiHover = false;

  /**
   * Makes the router in `container` and reads the picks that this browser kept (receivers, sound card, aliases).
   *
   * Why: the host makes one router and mounts it.
   */
  constructor(container: HTMLElement, options: WebRouterOptions = {}) {
    this.container = container;
    this.audio = options.audio ?? null;
    this.daemonUrl = (options.daemonUrl ?? tapBase()).replace(/\/$/, '');
    this.onFlowHint = options.onFlowHint;
    this.onOpenFlow = options.onOpenFlow;
    this.onOpenReceivers = options.onOpenReceivers;
    this.onMeterInput = options.onMeterInput;
    this.onPlayFlow = options.onPlayFlow;
    try { this.receiverChoice = JSON.parse(localStorage.getItem('wr.rxChoice') || '{}') || {}; } catch { /* private window */ }
    try { this.scDevice = localStorage.getItem('wr.scDevice') || ''; } catch { /* private window */ }
    try { const savedAliases = JSON.parse(localStorage.getItem(IN_ALIAS_KEY) || '[]'); if (Array.isArray(savedAliases)) this.inAlias = INPUTS.map((_, inputIndex) => String(savedAliases[inputIndex] ?? '')); } catch { /* private window */ }
    this.setMeterInputs(this.meterInputs);
    this.exclusive(PRESETS.broadcast.select); // one input per output from the start
  }

  /**
   * Starts the router without its grid: the TAP watch, the sound card list and the API hover. It runs one time.
   *
   * Why: the monitor knobs, the receivers, the POD-33 and the meter inputs use the router's state at launch, but the
   * grid (4,500 elements) is built only when the router is first shown (XTM.WBSps.ca#39, lazy mount). Each method that
   * writes the grid finds no grid before mount() and does nothing.
   */
  start(): this {
    if (this.started) return this;
    this.started = true;
    this.watchDaemon();
    void this.loadSoundCards();
    if (!this.scWatch && navigator.mediaDevices?.addEventListener) {
      this.scWatch = true;
      navigator.mediaDevices.addEventListener('devicechange', () => void this.loadSoundCards());
    }
    if (!this.apiHover) { this.apiHover = true; registerApiHover((element) => this.apiOf(element)); }
    return this;
  }

  /** True after start(). Why: start() and mount() run its work one time. */
  private started = false;

  /**
   * Builds the grid into its container, wires its events and calls start(). Why: the host calls it when it first shows
   * the router.
   */
  mount(): this {
    installKnobDefs(); // the square VU's gradients (its card, lamp, case), once in the document
    this.container.innerHTML = this.renderHtml();
    this.dotNames(this.container);
    const pick = (selector: string) => this.container.querySelector(selector) as Element;
    this.needles = {
      inputLeft: INPUTS.map((_, inputIndex) => pick(`#wrInNeedleL${inputIndex}`)),
      inputRight: INPUTS.map((_, inputIndex) => pick(`#wrInNeedleR${inputIndex}`)),
      outputLeft: OUTPUTS.map((_, outputIndex) => pick(`#wrOutNeedleL${outputIndex}`)),
      outputRight: OUTPUTS.map((_, outputIndex) => pick(`#wrOutNeedleR${outputIndex}`)),
      inputPhase: INPUTS.map((_, inputIndex) => pick(`#wrInNeedleP${inputIndex}`)),
      // the second rack's M498 (the mirror)
      mirrorLeft: INPUTS.map((_, inputIndex) => pick(`#wrInMNeedleL${inputIndex}`)),
      mirrorRight: INPUTS.map((_, inputIndex) => pick(`#wrInMNeedleR${inputIndex}`)),
      mirrorPhase: INPUTS.map((_, inputIndex) => pick(`#wrInMNeedleP${inputIndex}`)),
      outputPhase: OUTPUTS.map((_, outputIndex) => pick(`#wrOutNeedleP${outputIndex}`)),
    };
    this.tabInformationElement = pick('#wrTabInfo');
    this.tabKey = '';
    this.receiverKey = '';
    this.attachEvents();
    gridKeys(this.container); // each grid one Tab stop, the arrows inside (XTM #180)
    this.refresh();
    if (!this.built) boardSource({ root: this.container, of: (module) => this.boardOf(module) });
    this.built = true;
    this.start();
    this.receiverKey = ''; this.inPickKey = ''; // the grid's own pickers are new: fill them
    this.renderReceivers();
    this.container.querySelectorAll<HTMLSelectElement>('[data-sc-pick]').forEach((picker) => this.fillScPick(picker)); // the cards start() found
    // Wires follow the layout: fonts loading, the tab being shown, the window resizing.
    this.wireObserver?.disconnect();
    this.wireObserver = new ResizeObserver(() => this.queueWires());
    this.container.querySelectorAll('.wr-grid').forEach((grid) => this.wireObserver!.observe(grid));
    // The hardware grid lives at the end of the routing bay (hidden: the M475As are in the Monitoring rack)
    this.hardwareElement = this.container.querySelector<HTMLElement>('.wr-hw-mod');
    this.hardware = null;
    this.mountHardwareGrid();
    // The M488 McCURDY SA141 after the hardware outputs: its own chunk (import()), out of the launch JavaScript.
    void import('./sa141').then((switcher) => switcher.placeReelTapeSwitcher(this.container, this.daemonUrl));
    return this;
  }

  /**
   * The Speakers' and the Cue/HP's side of their M475As (the Monitoring rack, Monitor.WBSps.ca): their grid columns are
   * hidden, the M475A's INPUT keys choose the input.
   *
   * Why: the M475As in the Monitoring rack choose the input of these outputs.
   */
  monitorLinks(): { speakers: RouterLink; cue: RouterLink } {
    return { speakers: this.outLink(OUT_SPEAKERS), cue: this.outLink(OUT_CUE) };
  }

  /**
   * The hardware grid (TAP outputs → sound cards) in its own tab. Why: the host can show the hardware grid in its own
   * tab.
   */
  mountHardware(element: HTMLElement): this {
    this.hardwareElement = element;
    element.innerHTML = `<div class="wr-rack"><div class="wr-grid-card wr-hw-card"></div></div>`;
    this.mountHardwareGrid();
    return this;
  }

  /** Makes the hardware output grid one time, in its card. Why: the grid needs its card and the output meters of the router. */
  private mountHardwareGrid(): void {
    const card = this.hardwareElement?.querySelector<HTMLElement>('.wr-hw-card');
    if (!card || this.hardware) return;
    this.hardware = new HardwareOutputs(card, this.daemonUrl, (tag) =>
      tag === 'HW 1' ? this.outputDecibels[OUT_SPEAKERS] ?? null : tag === 'HW 2' ? this.outputDecibels[OUT_CUE] ?? null : null).mount();
  }

  /**
   * The receivers in their own tab: receiver 1 … receiver 16, each its receiver module (the red picker of its stream, its yellow alias,
   * its AMS-81 keys, its channel 8 key) and its AMS-81 (rx8.ts receiveModules), two to a rack of ten. The Rx8 class keeps the
   * picks and the aliases of all sixteen.
   *
   * Why: the host shows the receivers in their own tab. The RX-8 module (the sixteen pickers again, with the aliases
   * and a channel key) and the AMS-81 of channel 8 left the tab (user, 2026-12-13: `"remove RX 1-16 and change receivers into`
   * `receivers 1-8 and 9-16, kybosh the other RX"`): each RX-n picks and names its own stream and has its own AMS-81
   * (user, 2026-12-13: "the receivers should come in and hit an AMS8", "all of them"); channel 8 picks its stream on the
   * router (the M498) or by a receiver's channel 8 key. `drawEye` draws the eight-channel audio flux capacitor of each S482 (user, 2026-12-16).
   */
  mountReceivers(element: HTMLElement, drawEye?: (canvas: HTMLCanvasElement, flowId: string) => void,
    meters?: (host: HTMLElement, flowId: string) => (() => void)): this {
    this.receiversElement = element;
    // two racks of receivers, receiver 1-8 and receiver 9-16 (user, 2026-12-08: "I would like 2 racks of recievers", "16... so 8 and 8")
    element.innerHTML = `<div class="wr-rx-pair wbs-bay" aria-label="Receivers: the stream each one listens to">${receiveModules()}</div>`;
    this.eightReceivers = new Receive8(element.querySelector<HTMLElement>('.wr-rx-pair')!, {
      daemonUrl: () => this.daemonUrl,
      all: () => this.allStreams(),
      streams: () => this.announcedStreams,
      mxl: () => this.mxlStreams,
      body: (slot, reference, label) => ({ ...this.receiverBody(7, reference), slot, label }),
      changed: () => { this.receiverKey = ''; this.renderReceivers(); this.renderWhat(); },
      channels: (reference) => Object.keys(RECEIVERS).filter((rowKey) => reference && this.receiverChoice[+rowKey] === reference).map((rowKey) => +rowKey),
      assign: (row, reference) => this.setReceiver(row, reference),
    });
    const lineOf = (slot: string) => +slot.slice(2) - 1; // rx3 → line 2
    wireAms81(element, {
      ams81: () => this.ams81,
      ams81Memory: () => this.amsMemory,
      choice: (slot) => this.eightReceivers?.lines()[lineOf(slot)]?.reference ?? '',
      postAms: (body) => this.postAms(body),
      renderAms: () => this.renderAms(),
      receive: (slot, reference) => this.eightReceivers?.assign(lineOf(slot), reference),
    });
    // The audio flux capacitors: 20 drawings a second, each only while it is on screen.
    if (drawEye) element.querySelectorAll<HTMLCanvasElement>('[data-rx-eye]').forEach((canvas) => shownEvery(canvas, 50, () => drawEye(canvas, canvas.dataset.rxEye!)));
    // The channel meters beside the eye: the host builds them and hands back a per-frame update
    if (meters) {
      // lazy: each set of bars its own frame loop, only while it is on screen (the second rack on its own tab)
      element.querySelectorAll<HTMLElement>('[data-rx-meters]').forEach((host) => { const draw = meters(host, host.dataset.rxMeters!); shownFrames(host, () => draw()); });
    }
    this.receiverKey = '';
    this.renderReceivers();
    return this;
  }

  /** Sets the audio engine of the page. Why: the host can make the audio engine after the router. */
  setAudio(audio: WebRouterAudio | null): void {
    this.audio = audio;
  }

  /**
   * Stops the probes, the uplink, the observer and the poll, and empties the container.
   *
   * Why: the host calls it when it removes the router.
   */
  destroy(): void {
    this.closeProbe();
    this.tabUplink.stop();
    this.wireObserver?.disconnect();
    this.wireObserver = null;
    if (this.daemonTimer !== null) window.clearInterval(this.daemonTimer);
    this.daemonTimer = null;
    this.container.innerHTML = '';
    this.built = false;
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
  private feedback(row: number, column: number): boolean {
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
  private routerOnline = false;
  /** What the TAP patches into each router output (the first input's flow), as it last said */
  private routerTap: (string | null)[] = Array(ROUTER_OUTPUTS).fill(null);

  /**
   * Tell the TAP what router output `col` takes (the input on it, or nothing). Why: the Tap makes the routes of the `RTR`
   * outputs.
   */
  private sendRouter(column: number): void {
    const row = this.matrix.findIndex((matrixRow) => matrixRow[column]);
    const flow = row >= 0 ? ROW_FLOW(row) : null;
    this.routerTap[column - OUT_ROUTER] = flow;
    this.post('/api/router', { out: column - OUT_ROUTER + 1, inputs: flow ? [flow] : [] });
    this.syncTabUplink();
  }

  /** The shared tab, sent to the TAP whenever it is shared (user, 2026-12-09: "i cant seem to route the browser to the
   *  other modules"; then "i see the signal … in the router.... but I cant put it on the console and the metering"):
   *  there it is the flow wbs-flow-browser-tab that router outputs, fader channels, PLACEMENT positions and meters
   *  all take, so it goes whatever picks it (sharing is the user's own act). Unshared or no TAP: nothing sent.
   *  Checked on each route and every tick of the daemon timer, on screen or not. */
  private tabUplink = sharedTabUplink(() => this.daemonUrl);
  /**
   * Sends the shared tab to the Tap while the Tap is online (see `tabUplink`), else stops it.
   *
   * Why: the Tap must have the shared tab while the router or a module uses it.
   */
  private syncTabUplink(): void {
    this.tabUplink.sync(this.daemonOnline ? this.audio?.tabStream?.() ?? null : null);
  }

  /**
   * The TAP's word on the router outputs: a crosspoint another page made shows here (an input sharing a flow with  the
   * one shown, reference 1 … 4, keeps the one shown).
   *
   * Why: each page shows the same routes.
   */
  private readRouter(reply: any): void {
    const outputs: any[] = Array.isArray(reply?.outputs) ? reply.outputs : [];
    // the `RTR` keys come alive (or go) with the TAP's router: redrawn when that changes, not on the next route
    let moved = this.routerOnline !== outputs.length > 0;
    this.routerOnline = outputs.length > 0;
    outputs.slice(0, ROUTER_OUTPUTS).forEach((output, outputIndex) => {
      const column = OUT_ROUTER + outputIndex, flow: string | null = output?.inputs?.[0] ?? null;
      this.routerTap[outputIndex] = flow;
      const currentRow = this.matrix.findIndex((matrixRow) => matrixRow[column]);
      if ((currentRow >= 0 ? ROW_FLOW(currentRow) : null) === flow) return;
      const row = flow ? INPUTS.findIndex((_, rowIndex) => ROW_FLOW(rowIndex) === flow) : -1;
      this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = rowIndex === row; });
      moved = true;
    });
    if (moved) this.refresh();
    this.syncTabUplink();
  }

  /** The TAP's AES67 transmitters by flow: the name it announces (null: an older TAP that takes no
   *  names) and the multicast address it sends to. */
  private tapTransmitters: Record<string, { name: string | null; address: string }> = {};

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
   * The receivers' lines for another view's receiver key (DISCOVERY, product audit 2026-12-10: a found stream to a receiver
   * in two clicks): receiver 1 … 16, each its name (alias, else what it receives) and whether it receives already.
   *
   * Why: DISCOVERY sends a found stream to a receiver.
   */
  receiveLineList(): { line: number; name: string; busy: boolean; reference: string }[] {
    return this.eightReceivers?.lines() ?? [];
  }

  /**
   * Line `lineIndex` (0 … 15) receives a found stream: by its announced name when the pickers list it (an AES67 / SAP
   * session), else by its SDP (Session Description Protocol) (RAVENNA, NMOS (Networked Media Open Specifications)). The reference taken, or null (no RX-8, nothing to receive by).
   *
   * Why: DISCOVERY sends a found stream to a receiver in two clicks.
   */
  receiveFound(lineIndex: number, name: string, sdp: string): string | null {
    const reference = this.announcedStreams.some((stream) => stream.id === name) ? name : sdp.trim().startsWith('v=') ? sdp.trim() : '';
    if (!this.eightReceivers || !reference) return null;
    this.eightReceivers.assign(lineIndex, reference);
    return reference;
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
  private sourceName(row: number): string {
    if (this.inAlias[row]) return this.inAlias[row];
    const hertzText = (frequency: number) => (frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`);
    if (row === IN_SOUNDCARD) {
      const label = this.scInputs.find((device) => device.id === this.scDevice)?.label;
      return label ? label.replace(/^monitor of /i, '') : INPUTS[row].name;
    }
    if (row === IN_TAB) return this.tabInfo?.title || INPUTS[row].name;
    if (isPod33Row(row)) {
      const output = this.pod33Outputs[row - IN_POD33];
      const frequencyText = !output.freq ? 'silence' : output.freqR && output.freqR !== output.freq ? `${hertzText(output.freq)}/${hertzText(output.freqR)}` : hertzText(output.freq);
      return `${INPUTS[row].name} ${frequencyText}${output.freq && output.levelDb > -100 ? ` ${output.levelDb} dBFS` : ''}`;
    }
    if (row === IN_BITBUDDY) {
      const bitBuddy = this.bitBuddyConfig;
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
  private routedName(rowIndex: number): string {
    const what = this.sourceName(rowIndex);
    return what && what !== INPUTS[rowIndex].name ? `${INPUTS[rowIndex].name}: ${what}` : INPUTS[rowIndex].name;
  }
  private sentRoutedFrom = '';

  /**
   * Tell the TAP any transmitter name that changed (its SDP, SAP and Bonjour follow).
   *
   * Why: the SDP, SAP and Bonjour names follow the routes.
   */
  private syncTransmitterNames(): void {
    if (!this.daemonOnline) return;
    // what feeds each flow: the TAP writes it into the SDP (i=) and re-announces on a change
    const from = this.routedFrom();
    const key = JSON.stringify(from);
    if (key !== this.sentRoutedFrom) {
      this.sentRoutedFrom = key;
      this.postAes({ routed_from: from });
    }
    // a name goes to the TAP only when this page's own name for it changes (user, 2026-12-07: "exactly"): not each
    // time the TAP's differs, so two pages (or a TAP that shortens a name) never post it back and forth
    for (const [flow, name] of Object.entries(this.transmitterNames())) {
      const transmitter = this.tapTransmitters[flow];
      if (!transmitter || transmitter.name === null) continue; // an older TAP takes no names
      if (this.sentNames.get(flow) === name) continue;
      this.sentNames.set(flow, name);
      if (transmitter.name === name) continue;
      transmitter.name = name;
      this.postAes({ flow_id: flow, name });
    }
  }

  /**
   * The TAP went away: stop every generator, drop the routes it carried, back to tab / sound card.
   *
   * Why: without the Tap the router has only the tab and the sound card.
   */
  private goOffline(): void {
    this.daemonOnline = false;
    this.audio?.stopPod33Generator();
    if (this.bitBuddyEngaged) { this.bitBuddyEngaged = false; this.audio?.stopBitBuddyGenerator(); }
    this.matrix.forEach((matrixRow, rowIndex) => matrixRow.forEach((on, columnIndex) => { if (on && !this.canRoute(rowIndex, columnIndex)) matrixRow[columnIndex] = false; }));
    if (this.activeInput >= IN_POD33) this.selectInput(IN_SOUNDCARD);
    this.syncMonitor();
    this.refresh();
  }

  /**
   * Polls the Tap: the Bit Buddy and the POD-33 (so that each page shows and controls the one shared generator), the
   * transmitters, the MXL flows, the receivers and the router.
   *
   * Why: the page must follow the Tap: its generators, transmitters, streams and receivers.
   */
  private watchDaemon(): void {
    if (this.daemonTimer !== null) return;
    const poll = () => {
      fetch(`${this.daemonUrl}/api/bitbuddy`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((st: { active?: boolean; config?: { pattern?: string }; test_tone?: { active?: boolean } }) => {
          const wasOnline = this.daemonOnline;
          this.daemonOnline = true;
          if (!wasOnline) { this.syncMonitor(); this.refresh(); this.pushReferences(); } // the full router (and the speakers through hardware output 1) come back; the references as this page has them
          // The daemon took over: silence the browser copy so it is only heard once.
          if (!wasOnline) this.audio?.stopBitBuddyGenerator();
          const pat = st.config?.pattern as BitBuddyConfig['pattern'] | undefined;
          const patChanged = !!pat && pat !== this.bitBuddyConfig.pattern;
          if (patChanged) this.bitBuddyConfig.pattern = pat!;
          if (Date.now() - this.bbLocalAt < 2000) return;
          if (!!st.active !== this.bitBuddyEngaged) this.applyBitBuddy(!!st.active);
          else if (patChanged) this.refresh();
        })
        .catch(() => {
          if (!this.daemonOnline) return;
          this.goOffline();
        });
    };
    const pollReceivers = () => {
      // The TAP's AES67 transmitters: their names follow what is routed into them
      // Only the four keys read here: the whole answer is about 330 kilobytes with the SDPs (XTM#42).
      fetch(`${this.daemonUrl}/api/aes67?fields=flow_id,name,multicast_ip,port`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const transmitters: any[] = Array.isArray(reply?.transmitters) ? reply.transmitters : [];
          this.tapTransmitters = Object.fromEntries(transmitters.map((transmitter) => [String(transmitter.flow_id), { name: typeof transmitter.name === 'string' ? transmitter.name : null, address: `${transmitter.multicast_ip}:${transmitter.port}` }]));
          this.syncTransmitterNames();
        })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/aoip/multicast`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const sessions: any[] = reply?.sap?.sessions ?? [];
          this.announcedStreams = sessions
            .filter((stream) => stream.multicast_ip && !stream.deleted && !stream.own) // never offer this TAP's own transmitters (a loop)
            .map((stream) => ({ id: String(stream.session_name || stream.id), name: String(stream.session_name || stream.id), address: `${stream.multicast_ip}:${stream.port}` }))
            .sort((first, second) => first.name.localeCompare(second.name));
          this.renderReceivers();
        })
        .catch(() => {});
      // Every audio flow in every MXL domain, nested ones too (a CBC (Canadian Broadcasting Corporation) file player's clip-player-audio): /api/mxl's
      // domains, not /api/status (685 kilobytes, the same domains three times over; 2026-12-11 network capture). Only the keys read
      // below: the whole /api/mxl is 228 kilobytes and new on every tick for its write heads (2.27 MB/s through the stream,
      // XTM#42, 2026-12-18); these are about 50 kilobytes and change only when a flow comes, goes or ages. A Tap from before
      // fields= sends the whole answer, which reads the same.
      fetch(`${this.daemonUrl}/api/mxl?fields=flow_id,id,label,format,media_type,home,age_sec,active`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const own = new Set([...Object.values(RECEIVERS).flatMap((receiver) => [receiver.flow, receiver.receive]), TAB_FLOW]); // the tab's own flow is channel 2 already
          const seen = new Set<string>();
          const out: ReceiverStream[] = [];
          for (const [label, dom] of Object.entries<any>(reply?.domains ?? {})) {
            for (const flow of dom?.flows ?? []) {
              const id = String(flow?.flow_id ?? flow?.id ?? '');
              const audio = /audio/.test(String(flow?.format ?? flow?.media_type ?? ''));
              if (!id || !audio || own.has(id) || seen.has(id) || flow.home === false) continue; // a receiver's own flow would loop
              seen.add(id);
              out.push({
                id: `mxl:${id}`, name: String(flow.label || id), address: String(dom?.label || label), mxl: true,
                age: typeof flow.age_sec === 'number' ? shortAge(flow.age_sec) : undefined, idle: flow.active === false,
              });
            }
          }
          this.mxlStreams = out;
          this.renderReceivers();
        })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/router`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => this.readRouter(reply))
        .catch(() => { if (this.routerOnline) { this.routerOnline = false; this.refresh(); } });
      fetch(`${this.daemonUrl}/api/testpoint`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => { const point = reply?.point; this.meterPoint = point?.kind && point.ref != null ? `${point.kind}|${point.ref}` : ''; this.renderReceivers(); })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/receiver`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          for (const [row, receiver] of Object.entries(RECEIVERS)) {
            const st = reply?.[receiver.slot];
            const point = st?.point;
            const reference = point?.ref == null ? undefined : point.kind === 'mxl' ? `mxl:${point.ref}` : String(point.ref);
            this.receiverStatus[+row] = { active: !!st?.active, kind: point?.kind, status: point?.status, error: point?.error, hint: point?.hint, source: point?.source, reference: reference, channels: typeof point?.channel_count === 'number' ? point.channel_count : undefined, labels: Array.isArray(point?.channel_labels) ? point.channel_labels.map(String) : undefined };
            if (st?.active && reference && !this.receiverChoice[+row]) this.receiverChoice[+row] = reference;
            // Always listening: a chosen stream the TAP is not receiving (restart, reload) is started
            if (!st?.active && this.receiverChoice[+row] && Date.now() - (this.receiverStartedAt[+row] ?? 0) > 10000) {
              this.receiverStartedAt[+row] = Date.now();
              this.startReceiver(+row);
            }
          }
          this.eightReceivers?.status(reply);
          this.renderReceivers();
          this.renderAms();
        })
        .catch(() => {});
      if (this.receiversElement && isShown(this.receiversElement)) {
        fetch(`${this.daemonUrl}/api/ams81`, { cache: 'no-store' })
          .then((response) => (response.ok ? response.json() : Promise.reject()))
          .then((reply) => { this.ams81 = reply ?? {}; this.renderAms(); })
          .catch(() => {});
      }
    };
    poll();
    pollReceivers();
    // Lazy flow (user, 2026-12-07: "ditto no bit buddy"): the Bit Buddy is asked for only while something showing it
    // is on screen (the router, its receivers, the XTM-4, the M452S); otherwise the flow's own line says whether the
    // TAP is there, and an offline TAP is looked for every 7th tick (10.5 s).
    // A flow that drops is a question, not an answer: the router goes to the tab and sound card only when the TAP itself
    // does not answer (within 10 s: a busy computer answers slowly). Why: a flow that dropped and came back flipped the
    // router between its 4 channels and the full TAP each second while the computer was loaded (user, 2026-12-20).
    onTapLink((online) => {
      if (online || !this.daemonOnline) return;
      fetch(`${this.daemonUrl}/api/version`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        .then((response) => { if (!response.ok) throw new Error(String(response.status)); })
        .catch(() => { if (this.daemonOnline) this.goOffline(); });
    });
    this.daemonTimer = window.setInterval(() => {
      const shown = isShown(this.container) || (!!this.receiversElement && isShown(this.receiversElement))
        || ['visualizerStage', 'btnToggleBitSpitter'].some((identifier) => isShown(document.getElementById(identifier)));
      // shown: every other tick (3 s; user, 2026-12-09: "why so many calls")
      ++this.bbIdle;
      if ((shown && this.bbIdle % 2 === 0) || (!this.daemonOnline && this.bbIdle % 7 === 0)) poll(); if (this.container.offsetParent !== null) this.renderWhat(); // the receivers' and transmitters' lists only while a router, its receivers or the transmitters show
      if (isShown(this.container) || (!!this.receiversElement && isShown(this.receiversElement)) || isShown(document.getElementById('mxlStage'))) pollReceivers();
      this.syncTabUplink(); // the tab shared or unshared, the TAP gone: no network, only a look
    }, 1500);
  }

  /**
   * The router's names on red dot-matrix screens (user, 2026-12-04: "red DOT MATRIX … 16 chars").
   *
   * Why: the names show as the screens of the modules.
   */
  private dotNames(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>('.wr-grid .wr-strip-name').forEach((element) => setDotName(element, element.textContent ?? '', FAN_COLUMNS));
    this.renderWhat();
  }

  /**
   * Type input `row`'s alias on the dot keyboard; it names the input everywhere from then on.
   *
   * Why: the user names each input.
   */
  private renameInput(row: number): void {
    const channel = INPUTS[row];
    if (!channel) return;
    askAlias(`${channel.tag} ${channel.name}`, this.inAlias[row] ?? '', this.inAlias, (alias) => {
      this.inAlias[row] = alias;
      try { localStorage.setItem(IN_ALIAS_KEY, JSON.stringify(this.inAlias)); } catch { /* ignore */ }
      window.dispatchEvent(new CustomEvent('wr-input-names'));
      this.renderWhat();
      this.syncTransmitterNames();
      this.refresh();
    });
  }

  /**
   * The RX-8's lines (the RX-8 module's, else as this browser last kept them): [line, stream reference, name].
   *
   * Why: the input pickers list the RX-8 lines.
   */
  private receiverLines(): [number, string, string][] {
    if (this.eightReceivers) return this.eightReceivers.picks().map((pick) => [pick.line, pick.reference, pick.name]);
    try {
      const choices: string[] = JSON.parse(localStorage.getItem('wr.rx8Choice') || '[]'), aliases: string[] = JSON.parse(localStorage.getItem('wr.rx8Alias') || '[]');
      return choices.map((reference, lineIndex) => [lineIndex, reference, aliases[lineIndex] || this.streamName(reference) || reference] as [number, string, string]).filter(([, reference]) => reference);
    } catch { return []; }
  }

  /**
   * What any input can receive (user, 2026-12-09: `"i want to be able to rx anything"`): the RX-8's lines, every stream.
   *
   * Why: each input can receive a stream.
   */
  private receiverOptions(row: number): string {
    const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
    const lines = this.receiverLines();
    // the row's own line kept listed while it receives, even before the TAP names it
    const own = ROW_RECEIVER[row];
    const shownLines = own !== undefined && !lines.some(([lineIndex]) => lineIndex === own) ? [[own, '', `RX ${own + 1}`] as [number, string, string], ...lines] : lines;
    return (shownLines.length ? `<optgroup label="RECEIVERS">${shownLines.map(([lineIndex, , name]) => `<option value="rx8:${lineIndex}">RX ${lineIndex + 1} ${escapeHtml(name)}</option>`).join('')}</optgroup>` : '')
      // the announced AES67 / SAP streams under their heading; the MXL flows behind "More…" (product audit 2026-12-10)
      + (this.announcedStreams.length ? `<optgroup label="AES67 / SAP">${this.announcedStreams.map((stream) => `<option value="rxs:${escapeHtml(stream.id)}">${escapeHtml(this.streamName(stream.id) ?? stream.name ?? stream.id)}</option>`).join('')}</optgroup>` : '')
      + (mxlListed() ? (this.mxlStreams.length ? `<optgroup label="MXL">${this.mxlStreams.map((stream) => `<option value="rxs:${escapeHtml(stream.id)}">${escapeHtml(this.streamName(stream.id) ?? stream.name ?? stream.id)}</option>`).join('')}</optgroup>` : '')
        : this.mxlStreams.length ? `<option value="__more">More: ${this.mxlStreams.length} MXL flows…</option>` : '');
  }

  /**
   * Input `row` receives: an RX-8 line (rx8:n), or a stream (rxs:reference) taken by the RX-8 line under the row (line row +
   * 1).
   *
   * Why: a pick of a stream on an input starts its receiver.
   */
  private receiveOn(row: number, value: string): void {
    let lineIndex: number;
    if (value.startsWith('rx8:')) lineIndex = +value.slice(4);
    else {
      lineIndex = row;
      const reference = value.slice(4);
      if (this.eightReceivers) this.eightReceivers.assign(lineIndex, reference);
      else {
        try { const choices: string[] = JSON.parse(localStorage.getItem('wr.rx8Choice') || '[]'); choices[lineIndex] = reference; localStorage.setItem('wr.rx8Choice', JSON.stringify(choices)); } catch { /* ignore */ }
        this.post('/api/receiver', { ...this.receiverBody(7, reference), slot: `rx${lineIndex + 1}` });
      }
    }
    ROW_RECEIVER[row] = lineIndex;
    saveRowReceiver();
    // its routes now carry the received stream (the TAP's router outputs take the row's flow)
    for (let column = OUT_ROUTER; column < OUT_ROUTER + ROUTER_OUTPUTS; column++) if (this.matrix[row]?.[column]) this.sendRouter(column);
    this.inPickKey = '';
    this.selectInput(row);
    this.renderWhat();
  }

  /**
   * An input selector's pick (not the sound card's or a receiver's, which have their own): the tab, a tone, a pattern.
   *
   * Why: each input picks its own source.
   */
  private pickInput(row: number, value: string): void {
    if (row === IN_TAB) {
      if (value === '__share') { this.audio?.connectSystemAudio('browser', true); this.selectInput(IN_TAB); }
    } else if (isPod33Row(row)) {
      if (value !== '') this.setPod33Output(row - IN_POD33, { freq: +value, freqR: undefined });
    } else if (row === IN_BITBUDDY) {
      if (value) this.setBitBuddyConfig({ pattern: value as BitBuddyConfig['pattern'] });
    }
    this.inPickKey = '';
    this.renderWhat();
  }

  private inPickKey = '';

  /**
   * The M498's selectors (their lists, when what they offer changed) and the aliases under them.
   *
   * Why: the selectors follow what the Tap offers.
   */
  private renderInPicks(): void {
    const bitBuddy = this.bitBuddyConfig;
    const key = JSON.stringify([this.tabInfo?.title ?? '', this.pod33Outputs, bitBuddy.pattern, bitBuddy.tone, bitBuddy.fileName ?? '', ROW_RECEIVER, this.allStreams().map((stream) => stream.id), this.receiverLines()]);
    const fresh = key !== this.inPickKey;
    this.inPickKey = key;
    INPUTS.forEach((_, rowIndex) => {
      if (!isReceiverRow(rowIndex)) this.container.querySelectorAll(`[data-in-alias="${rowIndex}"]`).forEach((aliasElement) => renderAlias(aliasElement, this.inAlias[rowIndex] ?? ''));
      if (rowIndex === IN_SOUNDCARD) { if (fresh) this.container.querySelectorAll<HTMLSelectElement>('[data-sc-pick]').forEach((picker) => this.fillScPick(picker)); return; }
      if (isReceiverRow(rowIndex)) return;
      // both racks' M498s (the second a mirror)
      this.container.querySelectorAll<HTMLSelectElement>(`select[data-in-pick="${rowIndex}"]`).forEach((picker) => this.fillInPick(picker, rowIndex, fresh));
    });
  }

  /**
   * One M498 selector's list (input `r`), when what it offers changed. Why: the list is made again only when it
   * changed.
   */
  private fillInPick(picker: HTMLSelectElement, rowIndex: number, fresh: boolean): void {
    const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
    const hertzText = (frequency: number) => (!frequency ? 'Silence' : frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`);
    const bitBuddy = this.bitBuddyConfig;
    {
      // (a selector drawn since the lists were last made is filled too: the router redraws its markup)
      if (document.activeElement === picker || (!fresh && picker.dataset.filled)) return;
      picker.dataset.filled = '1';
      let options: [string, string][] = [], current = '';
      if (rowIndex === IN_TAB) {
        options = [['tab', this.tabInfo?.title || 'Nothing shared'], ['__share', 'Share a tab…']];
        current = 'tab';
      } else if (isPod33Row(rowIndex)) {
        const output = this.pod33Outputs[rowIndex - IN_POD33];
        const levelText = output.levelDb > -100 ? ` ${output.levelDb}` : '';
        const list = POD_FREQUENCIES.includes(output.freq) ? POD_FREQUENCIES : [output.freq, ...POD_FREQUENCIES];
        options = list.map((frequency) => [String(frequency), `REF ${rowIndex - IN_POD33 + 1} ${hertzText(frequency).replace(" ", "")}${frequency ? levelText : ''}`]);
        current = String(output.freq);
      } else if (rowIndex === IN_BITBUDDY) {
        options = BIT_PATTERNS.filter(([pattern]) => pattern !== 'file' || bitBuddy.fileName).map(([pattern, label]) => [pattern, pattern === 'tone' ? `Tone ${hertzText(bitBuddy.tone)}` : pattern === 'file' ? bitBuddy.fileName || label : label]);
        current = bitBuddy.pattern;
      }
      if (ROW_RECEIVER[rowIndex] !== undefined) current = `rx8:${ROW_RECEIVER[rowIndex]}`;
      picker.innerHTML = options.map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('') + this.receiverOptions(rowIndex);
      picker.value = current;
    }
  }

  /**
   * Line 2 of an input's screen: what feeds it, without its name again (the receivers' is their stream, set by
   * renderRx).
   *
   * Why: the screens tell what feeds each input.
   */
  private renderWhat(): void {
    this.renderInPicks();
    INPUTS.forEach((_, rowIndex) => {
      if (isReceiverRow(rowIndex)) return;
      // receiving: the RX-8 line's name
      if (ROW_RECEIVER[rowIndex] !== undefined) { const line = this.receiverLines().find(([lineIndex]) => lineIndex === ROW_RECEIVER[rowIndex]); this.setWhat(rowIndex, `RX ${ROW_RECEIVER[rowIndex] + 1} ${line?.[2] ?? ''}`.trim()); return; }
      if (rowIndex === IN_TAB) { this.setWhat(rowIndex, this.tabInfo?.title || 'nothing shared'); return; }
      const what = this.sourceName(rowIndex);
      const name = INPUTS[rowIndex].name;
      this.setWhat(rowIndex, rowIndex === IN_SOUNDCARD && what === name ? 'Default input' : what.startsWith(name) ? what.slice(name.length).trim() || '—' : what);
    });
  }

  /** Put `text` on input `row`'s second line (the M498's screen). Why: renderWhat and the receivers call it. */
  private setWhat(row: number, text: string): void {
    setWhat(this.container, row, text);
  }

  // ───────────────────────────── markup ─────────────────────────────

  /** Gives the markup of the two router racks. Why: mount puts this markup in the container. */
  private renderHtml(): string {
    // two racks (user, 2026-12-08: "X 2", "but with 8 inputs total", "each module chooses one of those 8"): each the
    // M498 (the same eight inputs: the second a mirror, picked and named on either) and eight output modules, one
    // output each, its meter on top; the second rack starts a tab of its own (ROUTER 2), in APK.audio the rack under
    // the first. A key per input in each module, one lit, in the input's resistor colour.
    const part = (partNumber: 1 | 2, outputs: number[]) => {
      const columns = `<colgroup><col class="wr-col-inn"><col class="wr-col-inm">${outputs.map((outputIndex) => `<col class="wr-col-s${outputIndex >= OUT_CUE ? ' wr-tap-only' : ''}">`).join('')}</colgroup>`;
      const top = `<tr class="wr-mod-top">${M498_TOP}${outputs.map((outputIndex) => outputTop(outputIndex)).join('')}</tr>`;
      const foot = `<tr class="wr-mod-foot">${M498_FOOT}${outputs.map((outputIndex) => outputFoot(outputIndex, this.pod33LowHertz)).join('')}</tr>`;
      const heads = `<tr>
              <th class="wr-grid-corner wr-grid-inn" aria-label="Inputs down, outputs across"></th><th class="wr-grid-corner wr-grid-inm"></th>
              ${outputs.map((outputIndex) => this.renderOutputCell(OUTPUTS[outputIndex], outputIndex)).join('')}
            </tr>`;
      const body = INPUTS.map((channel, rowIndex) => this.renderInputRow(channel, rowIndex, outputs, partNumber === 2)).join('');
      return `
          <div class="wr-wire-wrap wr-part-${partNumber}"${partNumber === 2 ? ' data-rack-break="page"' : ''} style="--wr-n:${INPUTS.length};--wr-n-off:${IN_POD33}">
          <svg class="wr-wires" aria-hidden="true"></svg><svg class="wr-wires wr-fans" aria-hidden="true"></svg>
          <table class="wr-matrix-table wr-grid" aria-label="Crosspoint matrix bucket ${partNumber}: inputs down, outputs across">
            ${columns}<thead>${top}${heads}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot>
          </table>
          </div>`;
    };
    return `
      <div class="wr-rack">
        <div class="wr-grid-card">
          ${part(1, RACK_COLS[0])}
          ${part(2, RACK_COLS[1])}
          <!-- The hardware outputs (hidden: every output has its M475A in the Monitoring rack) -->
          ${HARDWARE_OUTPUT_MODULE}
        </div>

      </div>`;
  }

  /**
   * Row header = the input strip: tag · name · level, VU pair, ENGAGE. The crosspoints follow.
   *
   * Why: each row of the grid starts with its input.
   */
  private renderInputRow(channel: RouterChannel, rowIndex: number, outputs: number[], mirror = false): string {
    // the second rack's M498 is the first's mirror: the same selectors (data-in-pick), its own needles (wrInM…)
    return `<tr class="wr-grid-row${rowIndex >= IN_POD33 ? ' wr-tap-only' : ''}">
      ${model498Cells(channel, rowIndex, true, (tag) => this.meterPair(mirror ? 'wrInM' : 'wrIn', rowIndex, tag, 'crop'))}${crosspointCells(channel, rowIndex, outputs)}</tr>`;
  }

  /**
   * A module's meter: the first output's tag above its VU at the top, the second's VU above its tag at the foot.
   *
   * Why: each output module shows its meter.
   */
  private renderOutputCell(channel: RouterChannel, outputIndex: number, cell: 'th' | 'td' = 'th'): string {
    // the window only (the MP8's crop), the tape stuck across its foot: no bezel under it (user, 2026-12-12: "i would
    // like masking tape to be on top of the meter movement", "then the row 1 buttons can move up")
    return outputCell(channel, outputIndex, cell, this.pod33LowHertz, (over) => this.meterPair('wrOut', outputIndex, over, 'crop'));
  }

  /** the channel-bar boxes, found again only when the router's markup changed (not every frame: 2026-12-10, a page
   *  too busy to read the TAP's flow) */
  private channelBoxes: HTMLElement[] = [];
  /** the crosspoint keys, likewise */
  private crosspointKeys: HTMLElement[] = [];
  /**
   * Gives the boxes of the channel bars, found again only when the markup changed. Why: a search on each frame costs
   * too much.
   */
  private channelBars(): HTMLElement[] {
    if (!this.channelBoxes.length || !this.channelBoxes[0].isConnected || !this.channelBoxes[this.channelBoxes.length - 1].isConnected)
      this.channelBoxes = [...this.container.querySelectorAll<HTMLElement>('[data-chbars],[data-outch]')];
    return this.channelBoxes;
  }
  /**
   * Draws a bar for each channel of a receiver row (5.1 / 7.1 named by speaker), only when its stream has more than two
   * channels.
   *
   * Why: a stream with more than two channels shows each channel.
   */
  private drawChannelBars(): void {
    this.channelBars().forEach((box) => {
      const levels = box.dataset.outch !== undefined ? this.outputChannels[+box.dataset.outch] : this.sourceChannels[+box.dataset.chbars!];
      // written only when it changes: each write of `hidden`, even the same value, makes a style recalc (XTM #76)
      if (box.hidden !== !levels) box.hidden = !levels;
      if (!levels) return;
      if (box.childElementCount !== levels.length) {
        const names = SPEAKERS[levels.length];
        box.innerHTML = levels.map((_, channelIndex) => `<i title="${names?.[channelIndex] ?? `CH ${channelIndex + 1}`}"></i>`).join('');
      }
      // VU (0 = -18 dBFS) over -40 … +3
      // only a changed height is written: an unchanged one still costs a style recalculation
      levels.forEach((level, channelIndex) => {
        const bar = box.children[channelIndex] as HTMLElement, height = `${Math.max(0, Math.min(100, ((level + 40) / 43) * 100)).toFixed(0)}%`;
        if (bar.dataset.h !== height) { bar.dataset.h = height; bar.style.setProperty('--h', height); }
      });
    });
  }

  /**
   * A stereo VU of POD-33 reference tone `referenceIndex` (0-3) drawn into `host` (the `Ref Tones` page): the same meter as its router
   * strip, at the level the tone is set to while the POD-33 runs. Returns the per-frame redraw.
   *
   * Why: the `Ref Tones` page shows the meter of each reference.
   */
  referenceToneMeter(host: HTMLElement, referenceIndex: number): () => void {
    let left: Element | null = null, right: Element | null = null, phase: Element | null = null;
    return () => {
      if (!host.firstElementChild) {
        installKnobDefs();
        host.innerHTML = this.meterPair('wrRef', referenceIndex);
        left = host.querySelector(`#wrRefNeedleL${referenceIndex}`);
        right = host.querySelector(`#wrRefNeedleR${referenceIndex}`);
        phase = host.querySelector(`#wrRefNeedleP${referenceIndex}`);
      }
      const levels: [number, number] = this.pod33On[referenceIndex] ? this.pod33Decibels(referenceIndex) : [-60, -60];
      this.setMeter(left ?? undefined, right ?? undefined, clampDecibels(levels[0]), clampDecibels(levels[1]), phase, this.rowPhase(IN_POD33 + referenceIndex, levels, null));
    };
  }

  /**
   * The strip's meter: the small square VU, `tag` on the black of its case. Why: the inputs and the outputs use the
   * same meter.
   */
  private meterPair(prefix: string, index: number, tag = '', short: boolean | 'crop' = false): string {
    return renderSquareMeterPair(prefix, index, tag, short);
  }

  // ───────────────────────────── events ─────────────────────────────

  /**
   * Connects one listener for the clicks, changes and keys of the router. Why: the controls of the router must do their
   * job.
   */
  private attachEvents(): void {
    const root = this.container;
    // One delegated listener: every control carries a data-* attribute.
    root.addEventListener('input', (inputEvent) => {
      const target = inputEvent.target as HTMLInputElement;
      if (target.dataset?.outLevel !== undefined) this.setSpeakerLevel(parseFloat(target.value));
    });
    // a piece of masking tape on an output meter's black (output-module.ts outTapes)
    root.addEventListener('click', (clickEvent) => { chinClick(clickEvent, outTapes); }, true);
    // Control+Z (⌘Z): the route changes of a hand, back one at a time (not while typing in a field)
    document.addEventListener('keydown', (keyEvent) => {
      if (keyEvent.key.toLowerCase() !== 'z' || !(keyEvent.ctrlKey || keyEvent.metaKey) || keyEvent.shiftKey || keyEvent.altKey) return;
      if ((keyEvent.target as HTMLElement).closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      if (!root.getClientRects().length && !document.querySelector('#monitorStage .wr-hp-mod')?.getClientRects().length) return;
      // a held key repeats: one press, one step (a held key must not unwind all the routes)
      if (keyEvent.repeat) { if (this.undoSteps.length) keyEvent.preventDefault(); return; }
      if (this.undoRoute()) keyEvent.preventDefault();
    });
    root.addEventListener('keydown', (keyEvent) => {
      const al = (keyEvent.target as HTMLElement).closest<HTMLElement>('[data-in-alias]');
      if (!al || (keyEvent.key !== 'Enter' && keyEvent.key !== ' ')) return;
      keyEvent.preventDefault();
      this.renameInput(+al.dataset.inAlias!);
    });
    root.addEventListener('change', (changeEvent) => {
      const target = changeEvent.target as HTMLSelectElement;
      // "More: n MXL flows…": every picker lists them from now on (the AES67 / SAP streams first)
      if (target.value === '__more') {
        if (target.dataset?.rxPick !== undefined) showMoreStreams(target, this.receiverChoice[+target.dataset.rxPick] ?? '', () => { this.receiverKey = ''; this.renderReceivers(); });
        else if (target.dataset?.inPick !== undefined) {
          const rowIndex = +target.dataset.inPick;
          showMoreStreams(target, ROW_RECEIVER[rowIndex] !== undefined ? `rx8:${ROW_RECEIVER[rowIndex]}` : '', () => { this.inPickKey = ''; this.renderInPicks(); });
        }
        return;
      }
      if (target.dataset?.rxPick !== undefined) this.setReceiver(+target.dataset.rxPick, target.value);
      // any input receives (user, 2026-12-09: `"i want to be able to rx anything"`): an RX-8 line or a stream
      if (target.dataset?.inPick !== undefined && target.dataset.rxPick === undefined && /^rx[8s]:/.test(target.value)) { this.receiveOn(+target.dataset.inPick, target.value); return; }
      if (target.dataset?.inPick !== undefined && ROW_RECEIVER[+target.dataset.inPick] !== undefined) { delete ROW_RECEIVER[+target.dataset.inPick]; saveRowReceiver(); this.inPickKey = ''; }
      if (target.dataset?.scPick !== undefined) { this.setSoundCard(target.value); this.renderWhat(); }
      else if (target.dataset?.inPick !== undefined && target.dataset.rxPick === undefined) this.pickInput(+target.dataset.inPick, target.value);
    });
    root.addEventListener('click', (clickEvent) => {
      const element = clickEvent.target as HTMLElement;
      if (element.closest('[data-rx-open]')) { this.onOpenReceivers?.(); return; }
      const al = element.closest<HTMLElement>('[data-in-alias]');
      if (al && root.contains(al)) { this.renameInput(+al.dataset.inAlias!); return; }
      // Clicking an input strip (not its picker) plays that input
      const strip = element.closest<HTMLElement>('.wr-in-strip[data-in-idx], .wr-in-meter[data-in-idx]');
      if (strip && !element.closest('select') && root.contains(strip)) {
        // Control-click (⌘) channel 2: share a new tab (a plain click keeps the one shared)
        if (+strip.dataset.inIdx! === IN_TAB && (clickEvent.ctrlKey || clickEvent.metaKey)) this.audio?.connectSystemAudio('browser', true);
        this.selectInput(+strip.dataset.inIdx!);
        return;
      }
      const button = element.closest('button');
      if (!button || !root.contains(button)) return;
      const data = button.dataset;
      if (data.fbRow !== undefined) return this.toggleFallback(+data.fbRow, +data.fbCol!);
      // a lit crosspoint pressed again does nothing (product review S10, XTM#51: one click emptied a route): OFF empties it
      if (data.row !== undefined) {
        const row = +data.row, column = +(data.col ?? 0);
        if (this.matrix[row]?.[column]) return;
        this.onFallback.delete(column);
        this.handRoute(column, () => this.toggleCrosspoint(row, column));
        if (this.matrix[row]?.[column]) this.sayRoute(row, column, 'routed', 'Ctrl+Z to undo');
        return;
      }
      if (data.offCol !== undefined) {
        const fromKeyboard = document.activeElement === button;
        this.outputOff(+data.offCol);
        // OFF greys out and drops the focus: the keyboard stays in the grid (XTM #180)
        if (fromKeyboard) requestAnimationFrame(() => keepGridFocus(button));
        return;
      }
      if (data.inIdx !== undefined) return this.selectInput(+data.inIdx);
      if (data.outDim !== undefined) return this.toggleOut('dim', +data.outDim);
      if (data.lowHz !== undefined) {
        this.pod33LowHertz = this.pod33LowHertz === 400 ? 100 : 400;
        this.post('/api/mxl/low_tone', { hz: this.pod33LowHertz }); // the TAP's X67-3 flow follows
        const element = root.querySelector('#wrLowHz');
        setDotName(element, `${this.pod33LowHertz} Hz`, NAME_COLUMNS);
        this.syncTransmitterNames();
        return;
      }
      if (data.openFlow !== undefined) {
        const column = +data.openFlow;
        const flow = MXL_FLOW[column];
        if (flow) this.onOpenFlow?.(flow);
        return;
      }
    });
  }

  // ───────────────────────────── the API card ─────────────────────────────

  /**
   * What a router control is on the Audio Tap, for the card a resting pointer opens (src/app/api-hover.ts): the grid,
   * the receivers tab and the hardware outputs. Null outside the router.
   *
   * Why: the API hover shows the call for each control.
   */
  private apiOf(element: Element): ApiTarget | null {
    const hardwareTarget = this.hardware?.apiOf(element);
    if (hardwareTarget) return hardwareTarget;
    const htmlElement = element as HTMLElement;
    if (this.receiversElement?.contains(element)) return this.receiverApiOf(htmlElement);
    return this.container.contains(element) ? this.gridApiOf(htmlElement) : null;
  }

  /** The crosspoint grid and its input strips. Why: apiOf calls it for the grid. */
  private gridApiOf(element: HTMLElement): ApiTarget | null {
    const module = 'M498 Web Router';
    const does = 'Inputs down; the meter\'s INPUT 1–4 and the X67 transmitters across. One input per output.';
    const local = (control: string, value: string, path: string, range?: string): ApiTarget => ({ module, does, control, value, range, method: 'LOCAL', path });
    if (element.matches('button.wr-matrix-btn[data-row][data-col]')) {
      const row = +element.dataset.row!, column = +element.dataset.col!;
      const on = this.matrix[row][column], ok = this.canRoute(row, column);
      const control = `${INPUTS[row].tag} ${INPUTS[row].name} → ${OUTPUTS[column].tag}`;
      const value = !ok ? (this.daemonOnline ? 'not this input' : 'needs the TAP') : on ? 'made' : 'open';
      const flow = MXL_FLOW[column];
      if (column < METERS || !flow) {
        return { ...local(control, value, `the router's crosspoint grid: ${OUTPUTS[column].tag} is the meter's INPUT ${column + 1} key, in this page; not on the TAP`, 'one input per output; OFF empties it'),
          javascript: `xtmWebRouter.toggleCrosspoint(${row}, ${column})` };
      }
      // The transmitter carries its own source; the crosspoint tells the TAP what feeds it (SDP i=, its name)
      const after = on ? INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => rowIndex !== row && this.matrix[rowIndex][column] && this.canRoute(rowIndex, column)) : [row];
      return {
        module: `${OUTPUTS[column].tag} ${OUTPUTS[column].name}`, does: OUTPUTS[column].sub, control, value,
        range: 'one input per transmitter; the name it announces follows: {flow_id, name}',
        method: 'POST', path: '/api/aes67', body: { routed_from: { [flow]: after.map((rowIndex) => this.routedName(rowIndex)) } },
        read: `/api/aes67 → transmitters[flow_id="${flow}"].name, .sdp (i=)`,
      };
    }
    if (element.matches('[data-low-hz]')) {
      return {
        module: `${OUTPUTS[OUT_POD33_LOW].tag} ${OUTPUTS[OUT_POD33_LOW].name}`, does: OUTPUTS[OUT_POD33_LOW].sub,
        control: 'TONE', value: `${this.pod33LowHertz} Hz`, range: '400 | 100',
        method: 'POST', path: '/api/mxl/low_tone', body: { hz: this.pod33LowHertz === 400 ? 100 : 400 },
      };
    }
    if (element.matches('[data-open-flow]')) {
      const column = +element.dataset.openFlow!, flow = MXL_FLOW[column];
      if (!flow) return null;
      return {
        module: `${OUTPUTS[column].tag} ${OUTPUTS[column].name}`, does: OUTPUTS[column].sub,
        control: 'TRANSMITTER', value: this.tapTransmitters[flow]?.name ?? flow,
        method: 'GET', path: '/api/aes67', read: `/api/aes67 → transmitters[flow_id="${flow}"]`,
      };
    }
    if (element.matches('select[data-sc-pick]')) {
      const picker = element as HTMLSelectElement;
      return local('CH 1 DEVICE', picker.selectedOptions[0]?.textContent || 'Default input',
        "CH 1's sound card input, opened by this page's Web Audio (getUserMedia); not on the TAP", 'any audio input the browser offers');
    }
    const openReceiver = element.matches('[data-rx-open]') ? +element.dataset.rxInfo! : NaN;
    if (isReceiverRow(openReceiver)) return this.receiverApi(openReceiver, this.receiverChoice[openReceiver] ?? '');
    if (!element.matches('.wr-in-strip[data-in-idx]')) return null;
    const rowIndex = +element.dataset.inIdx!;
    const channel = INPUTS[rowIndex];
    const live = this.isInputLive(rowIndex) ? 'playing' : 'off';
    if (isPod33Row(rowIndex)) {
      const referenceIndex = rowIndex - IN_POD33;
      return {
        module: 'POD-33 Reference Tone', does: channel.sub, control: `${channel.tag} ${channel.name}`, value: this.pod33On[referenceIndex] ? 'playing' : 'off',
        range: 'restart: true plays it, false stops; channel stereo | left | right | invert',
        method: 'POST', path: '/api/test_tone', body: { ref: referenceIndex, ...this.toneBody({ ...this.pod33Config, ...this.pod33Outputs[referenceIndex] }), restart: true },
        read: `/api/test_tone → refs[${referenceIndex}].active, freq, level_db (its flow ${referenceFlow(referenceIndex)})`,
      };
    }
    if (rowIndex === IN_BITBUDDY) {
      return {
        module: 'M452S Bit Spitter', does: channel.sub, control: `${channel.tag} ${channel.name}`, value: this.bitBuddyEngaged ? 'on' : 'off',
        range: 'active: true plays, false stops; pattern sweep | tone | pink | white | brown | walk1s | prbs | minmax | file',
        method: 'POST', path: '/api/bitbuddy', body: this.bitBuddyPayload(), // the strip plays it (selectInput → setBitBuddy(true))
        read: '/api/bitbuddy → active, config',
      };
    }
    if (isReceiverRow(rowIndex)) return this.receiverApi(rowIndex, this.receiverChoice[rowIndex] ?? '');
    return local(`${channel.tag} ${channel.name}`, live, rowIndex === IN_TAB
      ? "plays the shared tab in this page's Web Audio (getDisplayMedia); shared, the page sends it to the TAP (POST /api/ingest/browser-tab, flow wbs-flow-browser-tab)"
      : "plays the sound card input in this page's Web Audio (getUserMedia); not on the TAP");
  }

  /** A receiver row: the stream it listens to (POST /api/receiver). Why: the API cards of the receivers use it. */
  private receiverApi(rowIndex: number, reference: string, control = 'STREAM'): ApiTarget {
    const channel = INPUTS[rowIndex], slot = RECEIVERS[rowIndex].slot, st = this.receiverStatus[rowIndex];
    const current = this.receiverChoice[rowIndex] ?? '';
    return {
      module: `${channel.tag} ${channel.name} receiver`, does: channel.sub, control,
      value: st?.active ? this.streamName(current) || current || 'listening' : 'nothing',
      range: 'kind aoip: an announced session, "addr:port/Nch/L24" or an SDP; kind mxl: a flow id; {slot, stop: true} stops it',
      method: 'POST', path: '/api/receiver', body: this.receiverBody(rowIndex, reference), read: `/api/receiver → ${slot}.point.ref`,
    };
  }

  /**
   * The Receivers tab: an RX-n's picker (POST /api/receiver on its slot receive<n>).
   *
   * Why: apiOf calls it for the receivers tab.
   */
  private receiverApiOf(element: HTMLElement): ApiTarget | null {
    const amsSlot = element.closest<HTMLElement>('[data-ams]')?.dataset.ams ?? element.closest<HTMLElement>('[data-ams-grid]')?.dataset.amsGrid;
    if (amsSlot && !element.matches('select, [data-rx8-alias], [data-rx8-ams]')) return amsApiOf(element, amsSlot, this.eightReceivers?.name(+amsSlot.slice(2) - 1) ?? amsSlot, this.ams81[amsSlot]);
    if (!element.matches('select[data-rx8-pick]')) return null;
    const lineIndex = +element.dataset.rx8Pick!, value = (element as HTMLSelectElement).value;
    const line = this.eightReceivers?.lines()[lineIndex];
    const slot = `rx${lineIndex + 1}`;
    const reference = value.startsWith('__') ? line?.reference ?? '' : value;
    return {
      module: `S482 audio monitor ${lineIndex + 1} (RX ${lineIndex + 1})`, does: `receives a stream on TAP slot ${slot}, folds it to stereo and sends the fold-down (flow wbs-rx${lineIndex + 1}-ams81)`,
      control: 'STREAM', value: line?.busy ? line.name : 'nothing',
      range: 'kind aoip: an announced session, "addr:port/Nch/L24" or an SDP; kind mxl: a flow id; {slot, stop: true} stops it',
      method: 'POST', path: '/api/receiver', body: reference ? { ...this.receiverBody(7, reference), slot } : { slot, stop: true }, read: `/api/receiver → ${slot}.point.ref`,
    };
  }

  // ───────────────────────────── routing ─────────────────────────────

  /** The transmitters' names and routed-from, one POST at a time (user, 2026-12-09: "no tap for a few seconds"): each
   *  re-announces its SDP (about 0.2 s in the TAP), and twenty at once held all six of the page's connections to the TAP */
  private aesChain: Promise<unknown> = Promise.resolve();
  /**
   * Sends one POST /api/aes67 after the one before it. Why: many POSTs at one time held all connections of the page to
   * the Tap (see `aesChain`).
   */
  private postAes(body: unknown): void {
    this.aesChain = this.aesChain.then(() => fetch(`${this.daemonUrl}/api/aes67`, {
      // flow: '': the answer carries no transmitter. It is not read, and all of them are about 330 kilobytes (XTM#42).
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(body as object), flow: '' }),
    }).catch(() => {}));
  }

  /**
   * Sends a JSON (JavaScript Object Notation) POST to the Tap and ignores the reply. Why: the router sends many controls to the Tap; a fault is not
   * shown.
   */
  private post(path: string, body?: unknown): void {
    fetch(`${this.daemonUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {});
  }

  /** Resumes the audio context. Why: a browser starts the audio context suspended until a hand acts. */
  private resumeAudio(): void {
    const context = this.audio?.ctx;
    if (context && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Gives the speaker gain: the level, −20 decibels when dimmed. Why: the speakers use the level and the dim together. */
  private monitorGain(): number {
    return this.speakerLevel * (this.outDims[OUT_SPEAKERS] ? 0.1 : 1);
  }

  /**
   * Set the speaker level (0…1); the -20 decibels dim still applies on top. Why: the strip fader and Settings → Monitor
   * Volume set it.
   */
  setSpeakerLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, isFinite(level) ? level : this.speakerLevel));
    if (clamped === this.speakerLevel) return;
    this.speakerLevel = clamped;
    this.audio?.setMonitorVolume(this.monitorGain());
    this.refresh();
  }

  /**
   * Re-derive the physical monitor (speakers) state from the matrix. Why: the speakers and Cue/HP follow the routes.
   */
  private syncMonitor(): void {
    if (!this.audio) return;
    // Speakers: through the TAP's hardware output 1 bus when it runs (the hardware tab picks the card)
    this.audio.setMonitorSink?.(this.daemonOnline);
    const active = this.activeInput;
    const on =
      this.matrix[active][OUT_SPEAKERS] ||
      INPUTS.some((_, rowIndex) => isPod33Row(rowIndex) && this.pod33On[rowIndex - IN_POD33] && this.matrix[rowIndex][OUT_SPEAKERS]) ||
      (this.bitBuddyEngaged && this.matrix[IN_BITBUDDY][OUT_SPEAKERS]);
    this.audio.setMonitor(on && !this.outMutes[OUT_SPEAKERS], this.monitorGain());
    // Cue / HP is its own output (the TAP's hardware output 2), not a second way onto the speakers
    const cue = !this.externalSource && this.matrix[active][OUT_CUE] && !this.outMutes[OUT_CUE];
    if (cue !== this.cueOn) { this.cueOn = cue; this.audio.setCue?.(cue); }
  }

  /**
   * After any route or generator change: check what the TAP is actually doing against what the router asked for, and
   * re-send whatever did not take (twice: right away and once the TAP's workers have had time to start). The router's
   * word wins here.
   *
   * Why: a change can fail to take in the Tap.
   */
  private kick(): void {
    for (const timer of this.kickTimers) clearTimeout(timer);
    this.kickTimers = [400, 1600].map((delay) => window.setTimeout(() => void this.reconcile(), delay));
  }

  /**
   * Compares the Tap with the router and sends again what did not take (see `kick`). Why: the Tap must do what the
   * router asked.
   */
  private async reconcile(): Promise<void> {
    if (this.daemonOnline) {
      try {
        const st = await fetch(`${this.daemonUrl}/api/bitbuddy`, { cache: 'no-store' }).then((response) => response.json());
        // each reference against the TAP's: on / off, listened to, its setting
        const references: Record<string, unknown>[] = st?.test_tone?.refs ?? [];
        this.pod33Outputs.forEach((_, outputIndex) => {
          const sent = references[outputIndex], settings = { ...this.pod33Config, ...this.pod33Outputs[outputIndex] };
          if (!sent) return;
          const wrong = !!sent.active !== this.pod33On[outputIndex] || !!sent.listen !== this.listening(outputIndex) || (this.pod33On[outputIndex] && (
            sent.freq !== settings.freq || (sent.freq_r ?? null) !== (settings.freqR ?? null) || sent.level_db !== settings.levelDb || sent.channel !== settings.channelMode
            || sent.beep_hz !== (settings.beep ?? 0) || !!sent.beep_left !== !!settings.beepLeft || (sent.pps ?? 0) !== (settings.pps ?? 0)));
          if (wrong) { console.info(`[router] POD-33 REF ${outputIndex + 1} out of step with the TAP: re-sent`); this.sendReference(outputIndex); }
        });
        if (!!st?.active !== this.bitBuddyEngaged) {
          console.info('[router] Bit Spitter out of step with the TAP: re-sent');
          this.post('/api/bitbuddy', this.bitBuddyEngaged ? { ...this.bitBuddyPayload(), restart: true } : { active: false });
        }
        this.bbLocalAt = Date.now(); // the next poll does not undo this
      } catch { /* the poll notices the TAP going away */ }
    }
    this.syncMonitor();
    this.hintFlow();
    this.refresh();
  }

  /**
   * Tells the host which flow plays now (the Bit Spitter, a reference or the master bus). Why: the meters read the flow of
   * what plays.
   */
  private hintFlow(): void {
    const referenceIndex = isPod33Row(this.activeInput) ? this.activeInput - IN_POD33 : -1;
    const flow = this.bitBuddyEngaged && (this.activeInput === IN_BITBUDDY || referenceIndex < 0)
      ? FLOW_BITS
      : referenceIndex >= 0 && this.pod33On[referenceIndex] ? referenceFlow(referenceIndex) : FLOW_MASTER;
    this.onFlowHint?.(flow);
  }

  // ── FALL BACK WHEN SILENT (user, 2026-12-09): per output a second input, taken while its own is silent ──────────
  /** output → its fall-back input (kept in this browser) */
  private fallback: Record<number, number> = (() => { try { return JSON.parse(localStorage.getItem('wr.fallback') || '{}'); } catch { return {}; } })();
  /** the router's picks and names changed in another window (the statebase): read again, drawn again */
  private stateHooked = onState((key) => key.startsWith('wr.') || key.startsWith('xtm.router'), () => {
    refill(this.fallback as Record<string, unknown>, 'wr.fallback');
    if (this.built) this.refresh();
  });
  /** output → the input it fell back from (on its fall-back now) */
  private onFallback = new Map<number, number>();
  /** output → since when its input has been silent (or, on fall-back, back) */
  private fallbackSince = new Map<number, number>();

  /**
   * Sets or clears input `row` as the fall-back of output `col` (kept in this browser).
   *
   * Why: the user picks the fall-back input of an output.
   */
  toggleFallback(row: number, column: number): void {
    if (this.fallback[column] === row) { delete this.fallback[column]; if (this.onFallback.has(column)) { const mainRow = this.onFallback.get(column)!; this.onFallback.delete(column); this.toggleCrosspoint(mainRow, column); } }
    else this.fallback[column] = row;
    try { localStorage.setItem('wr.fallback', JSON.stringify(this.fallback)); } catch { /* none */ }
    this.paintFallback();
  }

  /** Lights the fall-back keys. Why: the fall-back keys show which input is the fall-back and if it is in use. */
  private paintFallback(): void {
    this.container.querySelectorAll<HTMLElement>('.wr-fb-btn[data-fb-row]').forEach((button) => {
      const rowIndex = +button.dataset.fbRow!, columnIndex = +button.dataset.fbCol!;
      const set = this.fallback[columnIndex] === rowIndex;
      button.classList.toggle('set', set);
      button.classList.toggle('taken', set && this.onFallback.has(columnIndex));
      // its state for a screen reader (product review S12, XTM#52); written only when it changes
      if (button.getAttribute('aria-pressed') !== String(set)) button.setAttribute('aria-pressed', String(set));
    });
  }

  /**
   * Each frame: an output whose input has been silent (below −60 dBFS) 3 s takes its fall-back (if that has  signal);
   * on its fall-back, its own input back for 1 s returns it.
   *
   * Why: an output must not stay silent when a second input has signal.
   */
  private fallbackTick(rowDecibels: [number, number][]): void {
    const now = performance.now(), loud = (rowIndex: number) => Math.max(...(rowDecibels[rowIndex] ?? [-120, -120])) > -60;
    for (const [columnKey, fallbackRow] of Object.entries(this.fallback)) {
      const column = +columnKey;
      const back = this.onFallback.get(column);
      if (back !== undefined) {
        if (!loud(back)) { this.fallbackSince.delete(column); continue; }
        if (!this.fallbackSince.has(column)) this.fallbackSince.set(column, now);
        if (now - this.fallbackSince.get(column)! >= 1000) { this.onFallback.delete(column); this.fallbackSince.delete(column); if (!this.matrix[back][column]) this.toggleCrosspoint(back, column); this.paintFallback(); }
        continue;
      }
      const main = this.matrix.findIndex((matrixRow) => matrixRow[column]);
      if (main < 0 || main === fallbackRow || loud(main) || !loud(fallbackRow) || !this.canRoute(fallbackRow, column)) { this.fallbackSince.delete(column); continue; }
      if (!this.fallbackSince.has(column)) this.fallbackSince.set(column, now);
      if (now - this.fallbackSince.get(column)! >= 3000) { this.fallbackSince.delete(column); this.toggleCrosspoint(fallbackRow, column); this.onFallback.set(column, main); this.paintFallback(); }
    }
  }

  /** The route changes that a hand made, newest last: the output, what fed it before and after (-1: nothing). Why:
   *  Control+Z (⌘Z) and the UNDO key take them back one at a time (XTM (Ward-Beck XTM console) issue 321). */
  private undoSteps: { column: number; before: number; after: number }[] = [];
  /** Does a change that a hand asked for on output `col`, and keeps it when the source changed. Why: undoRoute puts it back. */
  private handRoute(column: number, change: () => void): void {
    const before = this.fedBy(column);
    change();
    const after = this.fedBy(column);
    if (after === before) return;
    this.undoSteps.push({ column, before, after });
    if (this.undoSteps.length > UNDO_STEPS) this.undoSteps.shift();
  }

  /**
   * The input that feeds output `col` and can reach it, or -1. Why: a preset may leave a route the router cannot make
   * now (a generator on a meter without the TAP); it is not shown, so it does not count (XTM#175: Control+Z after a first
   * route tried to put that hidden one back and did nothing).
   */
  private fedBy(column: number): number {
    return this.matrix.findIndex((matrixRow, rowIndex) => matrixRow[column] && this.canRoute(rowIndex, column));
  }

  /** Says on screen and to a screen reader what happened to output `col` (XTM#176): "Soundcard In to Meter Input 3:
   *  routed", with the UNDO key while there is a change to take back. `spokenHint` is for the screen reader only. */
  private sayRoute(row: number, column: number, what: string, spokenHint = ''): void {
    this.sayLine(`${this.inputName(row)} to ${OUTPUTS[column]?.name ?? ''}: ${what}`, spokenHint);
  }

  /** Shows a line of the router at the foot of the window. Why: one place gives each line its UNDO key. */
  private sayLine(text: string, spokenHint = ''): void {
    const next = this.undoSteps.at(-1);
    let undoKey;
    if (next) {
      const output = OUTPUTS[next.column]?.name ?? '';
      const result = next.before >= 0 ? `${this.inputName(next.before)} back to ${output}` : `${output} off`;
      undoKey = { lettering: 'UNDO', name: `Undo: ${result}`, press: () => { this.undoRoute(); } };
    }
    footLine(text, { key: undoKey, spoken: spokenHint ? `${text} (${spokenHint})` : text });
  }

  /**
   * Takes back the newest route change of a hand; false when there is none. A change that something else has changed
   * since (a preset, another page, a fall-back) is not set back: the line says so, and the step is dropped.
   *
   * Why: a crosspoint pushed by mistake can empty a route, and an old step must not overwrite a newer route.
   */
  undoRoute(): boolean {
    const step = this.undoSteps.pop();
    if (!step) return false;
    const { column, before, after } = step;
    const output = OUTPUTS[column]?.name ?? '';
    if (this.fedBy(column) !== after) this.sayLine(`NOT UNDONE · ${output}: its source changed since`);
    else if (before >= 0 && !this.canRoute(before, column)) this.sayLine(`NOT UNDONE · ${this.inputName(before)} can not feed ${output} now`);
    else {
      this.onFallback.delete(column);
      // the source before; when the output was empty, the crosspoint that is lit goes out (the OFF key's path)
      const row = before >= 0 ? before : after;
      this.toggleCrosspoint(row, column);
      this.sayLine(`UNDONE · ${this.inputName(row)} to ${output}: ${before >= 0 ? 'routed back' : 'off'}`);
    }
    return true;
  }

  /**
   * OFF under an output's crosspoints: the input on it taken off (Control+Z or UNDO puts it back).
   *
   * Why: a lit crosspoint pushed again does nothing, so this is the only way to empty an output.
   */
  outputOff(column: number): void {
    const current = this.fedBy(column);
    if (current < 0) return;
    this.onFallback.delete(column);
    this.handRoute(column, () => this.toggleCrosspoint(current, column));
    this.sayRoute(current, column, 'off', 'Ctrl+Z to undo');
  }

  /**
   * Routes input `row` to output `col` (one input on each output): the meters, the speakers, the transmitters and the
   * `RTR` outputs.
   *
   * Why: a click on a crosspoint calls it.
   */
  toggleCrosspoint(row: number, column: number): void {
    if (!this.canRoute(row, column)) {
      // a press that changes nothing says why (#251)
      const reason = !this.daemonOnline && (row >= IN_POD33 || column >= OUT_CUE) ? 'no Audio Tap'
        : this.feedback(row, column) ? 'it would feed back into itself' : 'this output does not take this input';
      this.sayRoute(row, column, `${reason}: not routed`);
      return;
    }
    if (column < METERS) {
      // A meter input takes one source: the new crosspoint replaces the old, and the
      // meter's INPUT button follows (the host assigns and plays it). Clicking the lit
      // crosspoint empties that input (the host is told row -1).
      if (this.matrix[row][column]) {
        this.matrix[row][column] = false;
        this.refresh();
        this.onMeterInput?.(column + 1, -1);
        this.kick();
        return;
      }
      this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = rowIndex === row; });
      this.refresh();
      this.onMeterInput?.(column + 1, row);
      this.kick();
      return;
    }
    // Exclusive 1:1 routing: an output takes one input. Clicking the lit crosspoint
    // clears the output; any other crosspoint replaces its source.
    this.route(row, column, !this.matrix[row][column]);
    // a router output: the TAP patches the input in at once (sample for sample, at its own timestamp)
    if (isRouterColumn(column)) this.sendRouter(column);
    // Cue / HP goes to its own bus (hardware output 2), not the room: making its crosspoint is the unmute
    if (column === OUT_CUE && this.matrix[row][column]) this.outMutes[OUT_CUE] = false;
    if (column === OUT_SPEAKERS || column === OUT_CUE) this.syncMonitor(); // the crosspoint is the mute
    this.refresh();
    this.kick();
  }

  /** Exclusive 1:1: putting `row` on output `col` takes every other input off it. Why: an output takes one input. */
  private route(row: number, column: number, on: boolean): void {
    if (on) this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = rowIndex === row; });
    else this.matrix[row][column] = false;
  }

  /**
   * Presets may list several sources per output: keep one (the selected input, else the first).
   *
   * Why: an output takes one input.
   */
  private exclusive(prefer?: number): void {
    const columnCount = this.matrix[0]?.length ?? 0;
    for (let column = 0; column < columnCount; column++) {
      const rows = this.matrix.map((matrixRow, rowIndex) => (matrixRow[column] ? rowIndex : -1)).filter((rowIndex) => rowIndex >= 0);
      if (rows.length > 1) this.route(prefer !== undefined && rows.includes(prefer) ? prefer : rows[0], column, true);
    }
  }

  /**
   * Plays input `idx`: the tab, the sound card, a generator or a receiver. Why: a click on an input strip or a meter
   * key plays that input.
   */
  selectInput(rowIndex: number): void {
    if (!this.daemonOnline && rowIndex >= IN_POD33) return; // generators and receivers need the TAP
    // One input at a time for the Bit Spitter; the POD-33's references each run on their own (only the one picked is listened to)
    const was = this.activeInput;
    this.activeInput = rowIndex;
    this.inputIsFlow = false;
    const audio = this.audio;
    this.resumeAudio();
    if (rowIndex !== IN_BITBUDDY && this.bitBuddyEngaged) this.setBitBuddy(false, false);
    const receiverFlow = ROW_RECEIVER[rowIndex] !== undefined ? ROW_FLOW(rowIndex) : null;
    if (receiverFlow) { this.inputIsFlow = true; this.onPlayFlow?.(receiverFlow); this.onFlowHint?.(receiverFlow); }
    else if (isPod33Row(rowIndex)) {
      this.usePod33Output(rowIndex - IN_POD33);
      this.pod33On[rowIndex - IN_POD33] = true; // picked: it plays
      try { localStorage.setItem(POD_ON_KEY, JSON.stringify(this.pod33On)); } catch { /* private window */ }
    }
    else if (rowIndex === IN_BITBUDDY) this.setBitBuddy(true, false);
    else if (isReceiverRow(rowIndex)) this.startReceiver(rowIndex);
    else if (audio) {
      if (rowIndex === IN_SOUNDCARD) Promise.resolve(audio.connectSoundCard(this.scDevice || null)).catch(() => {}); // refused: the input's own lamp says so, not an uncaught error
      else if (rowIndex === 1) audio.connectSystemAudio('browser');
    }
    // the reference left and the reference picked: listened to or not (the TAP's input bus), the page's own copy
    for (const changedRow of new Set([was, rowIndex])) if (isPod33Row(changedRow)) this.sendReference(changedRow - IN_POD33);
    if (isPod33Row(rowIndex) || isPod33Row(was)) this.playLocal();
    this.syncMonitor();
    this.hintFlow();
    this.refresh();
    this.kick();
  }

  private scWatch = false;

  /**
   * Channel 1's list: every sound card input the browser offers (names appear once audio is allowed).
   *
   * Why: the user picks the sound card of channel 1.
   */
  private async loadSoundCards(): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.scInputs = devices
        .filter((device) => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default' && device.deviceId !== 'communications')
        .map((device, deviceIndex) => ({ id: device.deviceId, label: device.label || `Input ${deviceIndex + 1}` }));
    } catch { this.scInputs = []; }
    this.container.querySelectorAll<HTMLSelectElement>('[data-sc-pick]').forEach((picker) => this.fillScPick(picker));
  }

  /** One channel 1 selector (both racks' M498s): the sound cards. Why: each M498 has the same sound card picker. */
  private fillScPick(picker: HTMLSelectElement): void {
    if (document.activeElement === picker) return;
    const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
    const known = this.scInputs.some((device) => device.id === this.scDevice);
    // A sound card's outputs show up as "Monitor of …" inputs: listed as outputs to tap
    const isOut = (label: string) => /^monitor of /i.test(label);
    const inputs = this.scInputs.filter((device) => !isOut(device.label));
    const outputs = this.scInputs.filter((device) => isOut(device.label) && !/internal/i.test(device.label)); // not the TAP's internal buses
    const option = (device: { id: string; label: string }, label = device.label) => `<option value="${escapeHtml(device.id)}">${escapeHtml(label)}</option>`;
    picker.innerHTML = '<option value="">Default input</option>'
      + (this.scDevice && !known ? `<option value="${escapeHtml(this.scDevice)}">(not connected)</option>` : '')
      + (inputs.length ? `<optgroup label="Inputs">${inputs.map((device) => option(device)).join('')}</optgroup>` : '')
      + (outputs.length ? `<optgroup label="Outputs (tap what a card plays)">${outputs.map((device) => option(device, '▶ ' + device.label.replace(/^monitor of /i, ''))).join('')}</optgroup>` : '')
      + this.receiverOptions(IN_SOUNDCARD);
    picker.value = ROW_RECEIVER[IN_SOUNDCARD] !== undefined ? `rx8:${ROW_RECEIVER[IN_SOUNDCARD]}` : this.scDevice;
  }

  /** Choose channel 1's sound card input; it plays straight away. Why: the picker of channel 1 calls it. */
  setSoundCard(deviceId: string): void {
    this.scDevice = deviceId;
    this.scDenied = false;
    try { localStorage.setItem('wr.scDevice', deviceId); } catch { /* ignore */ }
    // A loopback / monitor input loses its routes to the outputs (no feedback)
    this.matrix.forEach((matrixRow, rowIndex) => matrixRow.forEach((on, columnIndex) => { if (on && !this.canRoute(rowIndex, columnIndex)) matrixRow[columnIndex] = false; }));
    this.selectInput(IN_SOUNDCARD);
    void this.loadSoundCards(); // names appear once the browser has been allowed the input
  }

  /**
   * Pick the stream a receiver row listens to; a live row switches over straight away.
   *
   * Why: the pickers of the receivers call it.
   */
  setReceiver(rowIndex: number, streamId: string): void {
    if (!isReceiverRow(rowIndex)) return;
    if (streamId) this.receiverChoice[rowIndex] = streamId; else delete this.receiverChoice[rowIndex];
    try { localStorage.setItem('wr.rxChoice', JSON.stringify(this.receiverChoice)); } catch { /* ignore */ }
    // Now listening to the TAP's own stream: its Repeater route would loop
    if (this.matrix[rowIndex][OUT_REPEATER] && !this.canRoute(rowIndex, OUT_REPEATER)) this.matrix[rowIndex][OUT_REPEATER] = false;
    this.refresh();
    if (!streamId) {
      this.post('/api/receiver', { slot: RECEIVERS[rowIndex].slot, stop: true });
      this.receiverStatus[rowIndex] = { active: false };
      this.renderReceivers();
      return;
    }
    this.startReceiver(rowIndex); // listening from now on, played or not
  }

  /**
   * Have the TAP receive the row's stream, then play the receiver's MXL flow. Why: a receiver row plays only what the
   * Tap receives.
   */
  private startReceiver(rowIndex: number): void {
    const receiver = RECEIVERS[rowIndex];
    const reference = this.receiverChoice[rowIndex];
    if (!reference) { this.renderReceivers(); return; }
    // Already receiving that flow (or just asked to): play it, don't restart it
    const current = this.receiverStatus[rowIndex];
    if (current?.active && current.reference === reference) {
      if (this.activeInput === rowIndex) { this.onPlayFlow?.(receiver.flow); this.onFlowHint?.(receiver.flow); }
      return;
    }
    this.receiverStatus[rowIndex] = { active: true, status: 'starting', reference: reference };
    this.renderReceivers();
    fetch(`${this.daemonUrl}/api/receiver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.receiverBody(rowIndex, reference)),
    }).catch(() => {}).finally(() => {
      if (this.activeInput === rowIndex) { this.onPlayFlow?.(receiver.flow); this.onFlowHint?.(receiver.flow); }
    });
  }

  /**
   * What POST /api/receiver takes to have receiver row `idx` listen to stream `ref` (none: stop it).
   *
   * Why: startReceiver and the API card use it.
   */
  private receiverBody(rowIndex: number, reference: string): Record<string, unknown> {
    const slot = RECEIVERS[rowIndex].slot;
    if (!reference) return { slot, stop: true };
    const mxl = reference.startsWith('mxl:');
    const label = this.streamName(reference)
      ?? (mxl ? reference.slice(4) : reference.startsWith('v=') ? /^s=(.*)$/m.exec(reference)?.[1]?.trim() || 'custom SDP' : reference.split('/')[0]);
    return { slot, kind: mxl ? 'mxl' : 'aoip', ref: mxl ? reference.slice(4) : reference, label };
  }

  /** Changes the AMS-81 of a receiver line (the TAP saves it); the reply is every fold-down. Why: the AMS-81 controls call it. */
  private postAms(body: Record<string, unknown>): void {
    fetch(`${this.daemonUrl}/api/ams81`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((reply) => { if (reply && !reply.error) { this.ams81 = reply; this.renderAms(); } })
      .catch(() => {});
  }

  /** Draws the AMS-81 of each receiver line: the lit selection, pairs past the stream's channels dark, the mix. Why: the controls show the Tap's state. */
  private renderAms(): void {
    if (!this.receiversElement) return;
    renderAms81(this.receiversElement, this.ams81, (slot) => this.eightReceivers?.lineState(+slot.slice(2) - 1), this.amsMemory);
  }

  /**
   * Receiver rows: the stream list and what the TAP says about each one. Why: the pickers and the screens follow the
   * streams and the Tap.
   */
  private renderReceivers(): void {
    // the grid or the receivers tab: either can be built first (both are built on first show, XTM.WBSps.ca#39)
    if (!this.built && !this.receiversElement) return;
    // The data tab's marks: ● METER = on the meters (test point), ⇄ ROUTED = the other receiver listens to it
    const pointOf = (id: string) => (id.startsWith('mxl:') ? `mxl|${id.slice(4)}` : `aoip|${id}`);
    const live = Object.keys(RECEIVERS).filter((rowKey) => this.receiverStatus[+rowKey]?.active && this.receiverStatus[+rowKey]?.reference).map((rowKey) => [+rowKey, this.receiverStatus[+rowKey].reference!] as const);
    const marks = (rowIndex: number, id: string) => [pointOf(id) === this.meterPoint ? '● METER' : '', live.some(([otherRow, reference]) => otherRow !== rowIndex && reference === id) ? '⇄ ROUTED' : ''].filter(Boolean).join(' ');
    const all = this.allStreams();
    const picks = this.eightReceivers?.picks() ?? [];
    const key = JSON.stringify([all, this.receiverChoice, this.meterPoint, live, picks]);
    const fresh = key !== this.receiverKey;
    this.receiverKey = key;
    this.eightReceivers?.render();
    for (const rowKey of Object.keys(RECEIVERS)) {
      const rowIndex = +rowKey;
      const current = this.receiverChoice[rowIndex] ?? '';
      // the router row's picker (the M498's input selector): the receivers' lines by alias first, then every stream
      for (const picker of this.container.querySelectorAll<HTMLSelectElement>(`[data-rx-pick="${rowIndex}"]`)) {
        if (!fresh || document.activeElement === picker) continue;
        const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));
        const receiverGroup = picks.length ? `<optgroup label="RECEIVERS">${picks.map((pick) => `<option value="${escapeHtml(pick.reference)}">RX ${pick.line + 1} ${escapeHtml(pick.name)}</option>`).join('')}</optgroup>` : '';
        picker.innerHTML = receiverPickerHtml(all, this.announcedStreams, this.mxlStreams, current, (id) => marks(rowIndex, id)).replace(/(<option value="">[^<]*<\/option>)/, `$1${receiverGroup}`);
        picker.value = current;
      }
      const st = this.receiverStatus[rowIndex];
      // a fault on the router row: the input's alias blinks the yellow alarm (the dot alarm rule)
      this.container.querySelectorAll(`[data-in-alias="${rowIndex}"]`).forEach((aliasElement) => renderAlias(aliasElement, this.inAlias[rowIndex] ?? '', st?.active ? st.error : null));
      const stream = all.find((stream) => stream.id === current);
      const state = !st?.active ? '' : st.error ? st.error : st.status === 'waiting' && st.hint ? st.hint : st.source || st.status || '';
      const addressElement = this.receiversElement?.querySelector(`[data-rx-addr="${rowIndex}"]`);
      if (addressElement) addressElement.textContent = stream?.address ?? '';
      // Receivers tab: the status; router row: the flow it listens to (picked in the Receivers tab)
      for (const root of [this.container, this.receiversElement]) {
        const informationElement = root?.querySelector(`[data-rx-info="${rowIndex}"]`);
        if (!informationElement) continue;
        const inTab = root === this.receiversElement;
        // a fault on the router row (user, 2026-12-04: "the row goes red"): the whole input row turns red, its information
        // stays the flow's name and the TAP's message is the tooltip, not a paragraph down the input column
        const failed = !!st?.error;
        const said = inTab ? state : (this.streamName(current) ?? current) || 'no flow';
        // Receivers tab: a fault is no paragraph but the screen, two lines of big yellow, blinking (setDotAlarm)
        if (inTab && failed) setDotAlarm(informationElement, st!.error!);
        else if (inTab) { clearDotAlarm(informationElement); informationElement.textContent = said; }
        else setDotName(informationElement, said, FAN_COLUMNS);
        informationElement.classList.toggle('wr-rx-error', failed && inTab);
        if (!inTab) {
          informationElement.closest('tr')?.classList.toggle('wr-row-fault', failed);
          if (failed) informationElement.setAttribute('title', st!.error!); else informationElement.removeAttribute('title');
        }
      }
    }
  }

  /**
   * The Speakers (hardware output 1) or Cue/HP (hardware output 2) output as its M475A drives it: INPUT keys = the router's inputs (one at a
   * time: the crosspoint of the hidden column; the lit key pressed again: off). Choosing an input is the unmute, as the
   * Cue/HP crosspoint always was. On the Speakers the wheel is the speaker level (monitorGain) and MUTE the router's;
   * Cue/HP keeps the TAP's knob and MUTE.
   *
   * Why: the M475A of each output controls it (monitorLinks).
   */
  private outLink(column: number): RouterLink {
    const currentRow = () => this.matrix.findIndex((matrixRow) => matrixRow[column]);
    const link: RouterLink = {
      inputs: () => INPUTS.map((_, row) => ({ row, label: this.inputName(row), ok: this.canRoute(row, column) })),
      selected: currentRow,
      select: (row) => {
        const was = currentRow();
        if (row < 0) { if (was >= 0) { this.handRoute(column, () => this.toggleCrosspoint(was, column)); this.sayRoute(was, column, 'off', 'Ctrl+Z to undo'); } return; }
        if (was !== row) { this.handRoute(column, () => this.toggleCrosspoint(row, column)); if (this.matrix[row]?.[column]) this.sayRoute(row, column, 'routed', 'Ctrl+Z to undo'); }
        if (this.matrix[row][column] && this.outMutes[column]) {
          this.outMutes[column] = false;
          this.syncMonitor();
          this.refresh();
        }
      },
      onChange: (listener) => this.onChange(() => listener()),
    };
    if (column !== OUT_SPEAKERS) return link;
    return {
      ...link,
      level: () => this.speakerLevel,
      setLevel: (level) => this.setSpeakerLevel(level),
      muted: () => this.outMutes[OUT_SPEAKERS],
      setMute: (muted) => { if (this.outMutes[OUT_SPEAKERS] !== muted) this.toggleOut('mute', OUT_SPEAKERS); },
    };
  }

  /** Force a source onto Monitor 1 (speakers) and unmute it. Why: the host can put a source on the speakers. */
  routeToSpeakers(rowIndex: number = this.activeInput): void {
    if (rowIndex !== this.activeInput) this.selectInput(rowIndex);
    this.route(rowIndex, OUT_SPEAKERS, true);
    this.outMutes[OUT_SPEAKERS] = false;
    this.resumeAudio();
    this.audio?.setMonitor(true, this.monitorGain());
    this.post('/api/force_speakers');
    this.refresh();
  }

  /**
   * Mirror the meter's INPUT 1-4 assignments: inputs[n] = router input on button n+1, or null.
   *
   * Why: the meter keys and the meter columns of the router show the same inputs.
   */
  setMeterInputs(inputs: (number | null)[]): void {
    for (let column = 0; column < METERS; column++) this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = inputs[column] === rowIndex; });
    this.meterInputs = inputs.slice(0, METERS);
    if (this.built) this.refresh();
  }

  /**
   * Sets the grid to preset `name` (presets.ts); the meter columns keep their inputs.
   *
   * Why: the host can set the whole grid to a preset.
   */
  applyPreset(name: string): void {
    const preset = PRESETS[name];
    if (!preset) return;
    this.matrix = cloneMatrix(preset.matrix);
    for (let column = 0; column < METERS; column++) this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = this.meterInputs[column] === rowIndex; });
    this.exclusive(preset.select);
    if (preset.select !== undefined) this.selectInput(preset.select);
    else this.refresh();
  }

  /** Turns the mute or the dim of output `idx` on or off. Why: the keys of an output call it. */
  private toggleOut(kind: 'mute' | 'dim', outputIndex: number): void {
    const flags = kind === 'mute' ? this.outMutes : this.outDims;
    flags[outputIndex] = !flags[outputIndex];
    if (outputIndex === OUT_SPEAKERS || outputIndex === OUT_CUE) {
      if (kind === 'mute') this.syncMonitor();
      else this.audio?.setMonitorVolume(this.monitorGain());
    }
    this.refresh();
  }

  /** The POD-33 the old way (one unit): every reference on or off together. Why: the old control of one unit stays. */
  setPod33(on: boolean, sync = true): void {
    this.pod33On.forEach((_, referenceIndex) => this.setPod33Ref(referenceIndex, on, false));
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
  }

  /**
   * Reference n on or off by itself (the others untouched): its own flow on the TAP, its own scope and VU.
   *
   * Why: each reference is a generator by itself.
   */
  setPod33Ref(referenceIndex: number, on: boolean, sync = true): void {
    if (referenceIndex < 0 || referenceIndex >= POD33_OUTPUTS) return;
    this.pod33On[referenceIndex] = on;
    try { localStorage.setItem(POD_ON_KEY, JSON.stringify(this.pod33On)); } catch { /* private window */ }
    this.sendReference(referenceIndex);
    this.playLocal();
    this.restartSpitterIfExternal();
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
    this.kick();
  }

  /**
   * The input picked is reference n: the TAP plays it into the input bus too (the others only on their flows).
   *
   * Why: only the reference picked goes into the input bus.
   */
  private listening(referenceIndex: number): boolean {
    return this.activeInput === IN_POD33 + referenceIndex && this.pod33On[referenceIndex];
  }

  /** reference n as this page has it, to the TAP. Why: each reference control sends its state. */
  private sendReference(referenceIndex: number): void {
    this.post('/api/test_tone', { ref: referenceIndex, ...this.toneBody({ ...this.pod33Config, ...this.pod33Outputs[referenceIndex] }), restart: this.pod33On[referenceIndex], listen: this.listening(referenceIndex) });
  }

  /**
   * Sends to the Tap, on connecting, only the references that the Tap has differently (reconcile compares each). It never
   * sends all four again (user, 2026-12-09: "no tap for a few seconds": four POSTs that each restarted the tones held
   * the connections of the page).
   *
   * Why: the Tap must have the references as this page has them, without restarting all tones.
   */
  private pushReferences(): void {
    void this.reconcile();
  }

  /**
   * The browser's own copy plays the reference picked as the input (while on), nothing else.
   *
   * Why: without the Tap the page plays the reference itself.
   */
  private playLocal(): void {
    const referenceIndex = this.activeInput - IN_POD33;
    if (isPod33Row(this.activeInput) && this.pod33On[referenceIndex]) this.audio?.startPod33Generator({ ...this.pod33Config, ...this.pod33Outputs[referenceIndex] });
    else this.audio?.stopPod33Generator();
  }

  /**
   * Another input took over (the meter keys): the POD-33's references keep running, only nothing listens to them here.
   *
   * Why: another input took over, but the references keep running.
   */
  quietPod33(): void {
    this.audio?.stopPod33Generator();
  }

  /** Turns the Bit Spitter on or off in the Tap and on this page. Why: the Bit Spitter control calls it. */
  setBitBuddy(on: boolean, sync = true): void {
    this.bbLocalAt = Date.now();
    this.post('/api/bitbuddy', on ? this.bitBuddyPayload() : { active: false });
    this.applyBitBuddy(on, sync);
    this.kick();
  }

  /**
   * Local state for the shared Bit Buddy; sound comes from the browser only when the daemon is away.
   *
   * Why: each page reflects the one generator.
   */
  private applyBitBuddy(on: boolean, sync = true): void {
    this.bitBuddyEngaged = on;
    this.route(IN_BITBUDDY, OUT_SPEAKERS, on);
    if (on && !this.daemonOnline) this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
    else this.audio?.stopBitBuddyGenerator();
    // With the TAP the spitter plays there: the meters read its flow (else they hear nothing)
    if (on && this.daemonOnline && this.activeInput === IN_BITBUDDY) this.onPlayFlow?.(FLOW_BITS);
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
  }

  /** Gives the body of POST /api/bitbuddy for the settings of this page. Why: setBitBuddy and the restarts send it. */
  private bitBuddyPayload() {
    const bitBuddy = this.bitBuddyConfig;
    return {
      active: true, pattern: bitBuddy.pattern, pro_mode: bitBuddy.proMode, audio_data: bitBuddy.audioData === 'audio', sample_rate: bitBuddy.sampleRate,
      level_db: bitBuddy.level, tone_hz: bitBuddy.tone, ext: bitBuddy.ext, ch_b: bitBuddy.bOff ? 'off' : bitBuddy.invert ? (bitBuddy.cycle ? 'cycle_invert' : 'invert') : bitBuddy.cycle ? 'cycle' : 'on',
      validity: bitBuddy.invalid, fault: bitBuddy.fault ?? 'clean', ext_locked: this.extRefLocked,
    };
  }

  /**
   * The Bit Spitter's looped file (WAV (Waveform Audio File Format) / MP3, decoded by the page): sent to the TAP as 16-bit stereo so it plays there
   * too, then selected as the source.
   *
   * Why: the user can loop a file on the Bit Spitter.
   */
  async setBitBuddyFile(name: string, left: Float32Array, right: Float32Array, rate: number): Promise<boolean> {
    let ok = true;
    if (this.daemonOnline) {
      const pcm = new Int16Array(left.length * 2);
      for (let sampleIndex = 0; sampleIndex < left.length; sampleIndex++) {
        pcm[2 * sampleIndex] = Math.max(-32768, Math.min(32767, Math.round(left[sampleIndex] * 32767)));
        pcm[2 * sampleIndex + 1] = Math.max(-32768, Math.min(32767, Math.round(right[sampleIndex] * 32767)));
      }
      const bytes = new Uint8Array(pcm.buffer);
      let bin = '';
      for (let byteIndex = 0; byteIndex < bytes.length; byteIndex += 0x8000) bin += String.fromCharCode(...bytes.subarray(byteIndex, byteIndex + 0x8000));
      ok = await fetch(`${this.daemonUrl}/api/bitbuddy/file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, rate, pcm_b64: btoa(bin) }),
      }).then((response) => response.ok, () => false);
    }
    this.setBitBuddyConfig({ pattern: 'file', fileName: name });
    return ok;
  }

  /**
   * SAMPLE RATE = `EXT` (the M452S, as the ABS-1 does) locks to an AES reference. In XTM the reference is the POD-33 DARS (Digital Audio Reference Signal) generator: engaged at a
   * rate the CS8412 accepts (30-50 kilohertz).
   *
   * Why: `EXT` needs a reference to lock to.
   */
  get extRefLocked(): boolean {
    return this.pod33Engaged && this.pod33Config.refClock !== 'int96';
  }

  /**
   * The settings handed to the audio engine: `ext` there means "`EXT` selected and unlocked" (muted).
   *
   * Why: the engine mutes the generator when `EXT` has no lock.
   */
  private spitterAudioSettings(): BitBuddyConfig {
    const bitBuddy = this.bitBuddyConfig;
    return { ...bitBuddy, ext: bitBuddy.ext && !this.extRefLocked };
  }

  /**
   * Restarts the Bit Spitter when it is on `EXT`. Why: the Bit Spitter must lock again when the POD-33 reference changes.
   */
  private restartSpitterIfExternal(): void {
    if (!this.bitBuddyEngaged || !this.bitBuddyConfig.ext) return;
    // `EXT` follows the POD-33 reference: the TAP or the browser re-locks (or mutes)
    if (this.daemonOnline) this.post('/api/bitbuddy', { ...this.bitBuddyPayload(), restart: true });
    else this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
  }

  /**
   * Plays POD-33 output n (0-3): it becomes the output that the POD-33 sends (its own frequency, level and channel, the
   * reference of the unit), and the POD-33 runs.
   *
   * Why: the POD-33 control plays one output.
   */
  playPod33Output(outputIndex: number): void {
    this.usePod33Output(outputIndex);
    this.setPod33Ref(outputIndex, true);
  }

  /** Makes POD-33 output n the output being played. Why: pod33Config is the output being played. */
  private usePod33Output(outputIndex: number): void {
    this.pod33Out = Math.max(0, Math.min(POD33_OUTPUTS - 1, outputIndex));
    Object.assign(this.pod33Config, this.pod33Outputs[this.pod33Out]);
  }

  /** The output being played, as the TAP's /api/test_tone takes it. Why: each reference control sends it. */
  private toneBody(settings: Pod33Config = this.pod33Config) {
    return { freq: settings.freq, freq_r: settings.freqR ?? null, level_db: settings.levelDb, channel: settings.channelMode, beep_hz: settings.beep ?? 0, beep_left: !!settings.beepLeft, pps: settings.pps ?? 0 };
  }

  /** Update one POD-33 output (0-3); the one playing restarts with it. Why: the POD-33 control changes one output. */
  setPod33Output(outputIndex: number, patch: Partial<Pick<Pod33Config, 'freq' | 'freqR' | 'levelDb' | 'channelMode' | 'beep' | 'beepLeft' | 'pps'>>): void {
    const out = this.pod33Outputs[outputIndex];
    if (!out) return;
    Object.assign(out, patch);
    if (outputIndex === this.pod33Out) Object.assign(this.pod33Config, patch);
    if (this.pod33On[outputIndex]) this.sendReference(outputIndex);
    if (this.activeInput === IN_POD33 + outputIndex) this.playLocal();
    this.refresh();
  }

  /**
   * Update POD-33 settings (restarts the generator if it is running). Frequency, level and  channel apply to the output
   * being played; the reference lock to the whole unit.
   *
   * Why: the POD-33 control changes the unit.
   */
  setPod33Config(patch: Partial<Pod33Config>): void {
    const { refClock: _referenceClock, ...perOut } = patch;
    Object.assign(this.pod33Outputs[this.pod33Out], perOut);
    Object.assign(this.pod33Config, patch);
    if (this.pod33On[this.pod33Out]) this.sendReference(this.pod33Out);
    this.playLocal();
    this.restartSpitterIfExternal();
    this.refresh();
  }

  /**
   * Update the M452S settings (restarts the generator if it is running). Why: the Bit Spitter control changes its settings.
   */
  setBitBuddyConfig(patch: Partial<BitBuddyConfig>): void {
    Object.assign(this.bitBuddyConfig, patch);
    if (!this.bitBuddyEngaged) { /* off: just remember the settings */ }
    else if (this.daemonOnline) this.post('/api/bitbuddy', { ...this.bitBuddyPayload(), restart: true });
    else this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
    this.refresh();
  }

  /**
   * Subscribe to state changes (routing, generators, mutes). Returns an unsubscribe function.
   *
   * Why: the panels of the host follow the router.
   */
  onChange(listener: (router: WebRouter) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ───────────────────────────── visuals ─────────────────────────────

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
  private inputIsFlow = false;

  /**
   * The meter's INPUT button plays router input `idx` by itself (no source is switched here): mark it as the router's
   * active input so its strip, its column and its needles follow.
   *
   * Why: the meter keys play inputs without the router.
   */
  markInput(rowIndex: number): void {
    this.activeInput = rowIndex;
    this.inputIsFlow = true;
    this.syncMonitor();
    this.refresh();
  }

  /**
   * Tells if input `i` has signal now: it plays, or it is a reference or the Bit Spitter that runs.
   *
   * Why: a live input glows (if it glows it goes).
   */
  private isInputLive(rowIndex: number): boolean {
    return (rowIndex === this.activeInput && !this.externalSource) || (isPod33Row(rowIndex) && this.pod33On[rowIndex - IN_POD33]) || (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged);
  }

  /**
   * Sync every button/LED/class to current state. Cheap; called after each change. Why: each change must show at once.
   */
  refresh(): void {
    const root = this.container;
    // Only a possible route is a button; without the TAP only the tab and sound card remain
    root.classList.toggle('wr-tap-off', !this.daemonOnline);
    this.paintFallback();
    root.querySelectorAll<HTMLButtonElement>('.wr-matrix-btn[data-row]').forEach((button) => {
      const ok = this.canRoute(+button.dataset.row!, +button.dataset.col!);
      button.classList.toggle('wr-na', !ok);
      button.disabled = !ok;
      const on = ok && this.matrix[+button.dataset.row!][+button.dataset.col!];
      button.classList.toggle('connected', on);
      // a lit crosspoint is pressed for a screen reader too (product review S12, XTM#52); written only when it changes
      if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on));
    });
    // each output's OFF: pressable only while something is on it (XTM#51)
    root.querySelectorAll<HTMLButtonElement>('.wr-off-btn[data-off-col]').forEach((button) => {
      const column = +button.dataset.offCol!;
      const empty = !this.matrix.some((matrixRow, rowIndex) => matrixRow[column] && this.canRoute(rowIndex, column));
      if (button.disabled !== empty) button.disabled = empty;
    });
    INPUTS.forEach((_, inputIndex) => {
      const live = this.isInputLive(inputIndex);
      // both racks' M498s
      root.querySelectorAll(`[id="wrInStrip${inputIndex}"]`).forEach((element) => { element.classList.toggle('selected', live); element.closest('tr')?.classList.toggle('live', live); });
      root.querySelectorAll(`[id="wrInMeter${inputIndex}"]`).forEach((element) => element.classList.toggle('selected', live));
    });
    OUTPUTS.forEach((_, outputIndex) => {
      root.querySelector(`[data-out-dim="${outputIndex}"]`)?.classList.toggle('active', this.outDims[outputIndex]);
    });
    // An output column is live when any live input is routed to it.
    OUTPUTS.forEach((_, outputIndex) => {
      const on = INPUTS.some((_, rowIndex) => this.isInputLive(rowIndex) && this.matrix[rowIndex][outputIndex]);
      root.querySelector(`#wrOutStrip${outputIndex}`)?.classList.toggle('selected', on);
    });

    this.queueWires();
    this.syncTransmitterNames();
    this.listeners.forEach((listener) => listener(this));
  }

  /** Draws the wires on the next frame. Why: many changes in one frame draw the wires one time. */
  private queueWires(): void {
    if (this.wireFrame) return;
    this.wireFrame = requestAnimationFrame(() => { this.wireFrame = 0; this.drawWires(); });
  }

  /**
   * The signal flow, drawn: each made crosspoint gets a wire from its input strip, left to right along the row to the
   * crosspoint, then up the column to the output, in the input's channel colour. Wires pass behind the other
   * crosspoints (broken around their buttons).
   *
   * Why: the user sees the signal flow.
   */
  private drawWires(): void {
    // each part its own wires (ROUTER 1 / 2): a route crossing from one part to the other runs to that part's edge
    // and on from the other's
    this.container.querySelectorAll<HTMLElement>('.wr-wire-wrap').forEach((wrap) => this.drawPartWires(wrap));
  }

  /** Draws the wires of one part (ROUTER 1 / 2). Why: drawWires calls it for each part. */
  private drawPartWires(wrap: HTMLElement): void {
    const svg = wrap.querySelector<SVGSVGElement>(':scope > .wr-wires:not(.wr-fans)');
    if (!svg) return;
    const box = wrap.getBoundingClientRect();
    if (!box.width) return; // hidden: drawn again when shown
    // both layers sized at once, before anything is measured against them (a write between reads is a forced layout)
    const WIDTH = wrap.scrollWidth, HEIGHT = wrap.scrollHeight;
    const fans = wrap.querySelector<SVGSVGElement>(':scope > .wr-fans');
    for (const layer of fans ? [svg, fans] : [svg]) {
      if (layer.getAttribute('width') !== String(WIDTH)) layer.setAttribute('width', String(WIDTH));
      if (layer.getAttribute('height') !== String(HEIGHT)) layer.setAttribute('height', String(HEIGHT));
    }
    // The Rack zooms its modules (CSS (Cascading Style Sheets) zoom): the screen boxes are zoomed, the SVG (Scalable Vector Graphics)'s own units are not
    const zoom = (wrap as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;
    // from where the wires' layer sits (inside a border: APK.audio's band over part 2)
    const origin = svg.getBoundingClientRect();
    const relative = (rectangle: DOMRect) => ({ left: (rectangle.left - origin.left) / zoom, right: (rectangle.right - origin.left) / zoom, top: (rectangle.top - origin.top) / zoom, bottom: (rectangle.bottom - origin.top) / zoom });
    const buttons = new Map<string, ReturnType<typeof relative>>();
    // only the buttons that show: a hidden one (a module of the other half in 2 × 2) measures 0 × 0 at the window's
    // corner and pulled its row's line up off its buttons (user, 2026-12-19: "the red line is not matching up when in 2 x 2")
    wrap.querySelectorAll<HTMLElement>('.wr-matrix-btn[data-row]').forEach((button) => { const rectangle = button.getBoundingClientRect(); if (rectangle.width && rectangle.height) buttons.set(`${button.dataset.row},${button.dataset.col}`, relative(rectangle)); });
    const here = INPUTS.map((_, rowIndex) => !!wrap.querySelector(`#wrInStrip${rowIndex}`));
    const first = here.indexOf(true);
    const GAP = 3;
    // A straight run from a to b on one axis, with gaps where buttons sit on it.
    const run = (fixed: number, start: number, end: number, holes: [number, number][], horizontal: boolean): string => {
      const cuts = holes.filter(([holeStart, holeEnd]) => holeEnd > start && holeStart < end).sort((first, second) => first[0] - second[0]);
      let path = '', at = start;
      for (const [holeStart, holeEnd] of cuts) {
        if (holeStart - GAP > at) path += horizontal ? `M${at},${fixed}H${holeStart - GAP}` : `M${fixed},${at}V${holeStart - GAP}`;
        at = Math.max(at, holeEnd + GAP);
      }
      if (end > at) path += horizontal ? `M${at},${fixed}H${end}` : `M${fixed},${at}V${end}`;
      return path;
    };
    if (fans) fans.innerHTML = fanScreens(wrap, relative, (rowIndex) => this.isInputLive(rowIndex)).join('');
    // an output's meter: in this part (its box), else past this part's top (a top meter) or foot (a bottom one)
    const head = (column: number) => {
      const header = wrap.querySelector(`#wrOutStrip${column}`);
      if (header) return relative(header.getBoundingClientRect());
      const edgeVertical = PAIR_SIDE(column) === 'a' ? -2 : HEIGHT + 2;
      return { left: 0, right: 0, top: edgeVertical, bottom: edgeVertical };
    };
    const columnCentre = (column: number) => { for (const [key, box] of buttons) if (key.endsWith(`,${column}`)) return (box.left + box.right) / 2; return null; };
    const columnHoles = (column: number, except?: ReturnType<typeof relative>) =>
      [...buttons].filter(([key, box]) => key.endsWith(`,${column}`) && box !== except).map(([, box]): [number, number] => [box.top, box.bottom]);
    const paths: string[] = [];
    INPUTS.forEach((_, rowIndex) => {
      const strip = wrap.querySelector(`#wrInStrip${rowIndex}`);
      const tag = strip?.querySelector('.wr-strip-tag');
      if (!strip || !tag) return;
      const colour = getComputedStyle(tag).backgroundColor;
      const live = this.isInputLive(rowIndex);
      const className = `wr-wire${live ? ' live' : ''}`;
      const routed = GRID_COLUMNS.filter((column) => this.matrix[rowIndex][column] && this.canRoute(rowIndex, column));
      // an input of the other part: only the runs up or down its columns that cross this one
      if (!here[rowIndex]) {
        const edgeVertical = rowIndex < first ? -2 : HEIGHT + 2;
        let path = '';
        for (const column of routed) {
          const centre = columnCentre(column), hr = head(column);
          if (centre === null) continue;
          if (hr.top > edgeVertical) path += run(centre, Math.max(0, edgeVertical), hr.top, columnHoles(column), false);
          else if (hr.bottom < edgeVertical) path += run(centre, hr.bottom, Math.min(HEIGHT, edgeVertical), columnHoles(column), false);
        }
        if (path) paths.push(`<path d="${path}" stroke="${colour}" class="${className}"/>`);
        return;
      }
      // from the meters module's edge (the names module is left of it): the VU stands where the MP8 fans it, so its
      // wire leaves the VU's face and curves to its own row at the module's edge
      const cellElement = wrap.querySelector(`#wrInMeter${rowIndex}`)?.closest('td') ?? strip;
      const stripBox = relative(cellElement.getBoundingClientRect());
      const face = meterFace(wrap, rowIndex, relative);
      const columns = routed.filter((column) => buttons.has(`${rowIndex},${column}`));
      const rowButtons = OUTPUTS.map((_, column) => buttons.get(`${rowIndex},${column}`)!).filter(Boolean);
      if (!rowButtons.length) return;
      // the row's own centre: its two columns of buttons sit 5 pixels up and 5 pixels down of it
      const rowMiddle = rowButtons.reduce((total, box) => total + (box.top + box.bottom) / 2, 0) / rowButtons.length;
      const faceMiddle = face ? (face.top + face.bottom) / 2 : rowMiddle;
      // the curve lands on the row a little into the matrix's first column (a VU right against the edge still bends)
      const leadEnd = face ? Math.max(stripBox.right, Math.min(Math.min(...rowButtons.map((box) => box.left)) - GAP - 2, stripBox.right + 28)) : stripBox.right;
      const middle = face ? (face.right + leadEnd) / 2 : 0;
      const lead = face ? `M${(face.right + 2).toFixed(1)},${faceMiddle.toFixed(1)}C${middle.toFixed(1)},${faceMiddle.toFixed(1)} ${middle.toFixed(1)},${rowMiddle.toFixed(1)} ${leadEnd.toFixed(1)},${rowMiddle.toFixed(1)}` : '';
      // every input's snake to the router (user, 2026-12-06: "snakes to the router"): from its VU to the matrix's
      // edge, dim until it makes a crosspoint
      if (!columns.length) {
        const edge = Math.min(...rowButtons.map((box) => box.left));
        const mirrorBox = relative((wrap.querySelector('.wr-mod-top > .wr-grid-inm') ?? strip).getBoundingClientRect());
        paths.push(`<path d="${lead}M${leadEnd},${rowMiddle}H${Math.max(leadEnd, Math.min(edge - GAP, mirrorBox.right + 6))}" stroke="${colour}" class="wr-wire wr-snake${live ? ' live' : ''}"/>`);
        return;
      }
      const far = buttons.get(`${rowIndex},${Math.max(...columns)}`)!;
      // Along the row: from the strip to the last crosspoint it makes
      let path = lead + run(rowMiddle, leadEnd, far.left - GAP, rowButtons.filter((box) => box !== far).map((box) => [box.left, box.right]), true);
      for (const column of columns) {
        const box = buttons.get(`${rowIndex},${column}`)!;
        const centre = (box.left + box.right) / 2;
        const hr = head(column);
        const holes = columnHoles(column, box);
        // Up the column to a top meter, down it to a bottom one (the second output of a module)
        if (hr.top > box.bottom) path += run(centre, box.bottom + GAP, Math.min(HEIGHT, hr.top), holes, false);
        else path += run(centre, Math.max(0, hr.bottom), box.top - GAP, holes, false);
      }
      paths.push(`<path d="${path}" stroke="${colour}" class="${className}"/>`);
    });
    svg.innerHTML = paths.join('');
    this.tapeColours(wrap);
  }

  /**
   * Gives each output's masking tape the colour of the input routed to it (user, 2026-12-14: "the masking tape should
   * inherit the router colour"): the first routed input's resistor colour, unless a hand coloured the tape; nothing
   * routed, the plain masking tape.
   */
  private tapeColours(wrap: HTMLElement): void {
    for (const column of GRID_COLUMNS) {
      const tape = wrap.querySelector<HTMLElement>(`#wrOutStrip${column} .mtape`);
      if (!tape) continue;
      if (outTapes.col[`out${column}`]) continue;
      const rowIndex = INPUTS.findIndex((_, inputIndex) => this.matrix[inputIndex]?.[column] && this.canRoute(inputIndex, column));
      const tag = rowIndex < 0 ? null : wrap.querySelector<HTMLElement>(`#wrInStrip${rowIndex} .wr-strip-tag`);
      const colour = tag ? getComputedStyle(tag).backgroundColor : '';
      if (!colour) { tape.style.removeProperty('--tape'); tape.removeAttribute('data-dark'); continue; }
      tape.style.setProperty('--tape', colour);
      const colourParts = colour.match(/\d+(\.\d+)?/g)?.map(Number) ?? [255, 255, 255];
      tape.toggleAttribute('data-dark', 0.299 * colourParts[0] + 0.587 * colourParts[1] + 0.114 * colourParts[2] < 110);
    }
  }

  // ───────────────────────────── metering ─────────────────────────────

  /**
   * A POD-33 output's level (VU decibels L, R) from its own settings (default: the one playing).
   *
   * Why: the meters show the generator without the audio.
   */
  private pod33Decibels(outputIndex = this.pod33Out): [number, number] {
    const { levelDb: levelDecibels, channelMode: mode, freq: frequency, beep, beepLeft, pps: pulsesPerSecond } = this.pod33Outputs[outputIndex] ?? this.pod33Config;
    const cal = frequency === 0 || levelDecibels <= -100 ? -60 : levelDecibels + 18; // dBFS → VU (0 VU = -18 dBFS)
    // A beep: the tone is off for the second half of each 1/beep s, on both sides or the left only (as the TAP makes it)
    // (on the clock, as the TAP counts it: every tick on the UTC (Coordinated Universal Time) second; a pulse-per-second pulse is too short to show, so it flicks)
    const gap = pulsesPerSecond ? ((Date.now() / 1000) * pulsesPerSecond) % 1 >= Math.max(0.1, 0.01 * pulsesPerSecond) : !!beep && ((Date.now() / 1000) * beep) % 1 >= 0.5;
    return [mode === 'right' || gap ? -60 : cal, mode === 'left' || (gap && !beepLeft) ? -60 : cal];
  }

  /**
   * Gives the level of the Bit Spitter (VU decibels L, R) from its settings. Why: the meters show the generator without the
   * audio.
   */
  private bitBuddyDecibels(): [number, number] {
    const bitBuddy = this.bitBuddyConfig, pattern = bitBuddy.pattern;
    if (bitBuddy.ext && !this.extRefLocked) return [-60, -60]; // `EXT` with no reference: clock stopped, muted
    const base = pattern === 'tone' ? (bitBuddy.level === null ? -60 : bitBuddy.level) : pattern === 'minmax' ? -1 : -14;
    const jitter = pattern === 'tone' ? 0 : Math.sin(Date.now() / 90) * 1.5;
    const secondMuted = bitBuddy.bOff || (bitBuddy.cycle && Math.floor(Date.now() / 520) % 2 === 1);
    return [base + jitter, secondMuted ? -60 : base - jitter];
  }

  /**
   * Moves the L, R and PHASE needles of one meter. Why: each meter of the router uses it.
   * A needle is written only when its angle changed. Why (XTM #76): each write of `transform`, even the same value,
   * makes a style recalc; a meter at rest (no signal, a steady tone) wrote about 2,400 of them a second.
   */
  private setMeter(left: Element | undefined, right: Element | undefined, decibelsLeft: number, decibelsRight: number, phaseNeedle?: Element | null, phase = 0): void {
    const angle = (decibels: number) => squareAngle(decibels).toFixed(1);
    const [pivotHorizontal, pivotVertical] = SQUARE_PIVOT;
    const put = (element: Element | null | undefined, transform: string) => { if (element && element.getAttribute('transform') !== transform) element.setAttribute('transform', transform); };
    put(left, `rotate(${angle(decibelsLeft)} ${pivotHorizontal} ${pivotVertical})`);
    put(right, `rotate(${angle(decibelsRight)} ${pivotHorizontal} ${pivotVertical})`);
    if (phaseNeedle) {
      // PHASE on the face's percentage scale (100% = 0 VU): p% = 20·log10(p) VU, at rest with nothing
      const clamped = Math.max(0, Math.min(1, phase));
      put(phaseNeedle, `rotate(${clamped > 0.01 ? angle(20 * Math.log10(clamped)) : angle(-60)} ${pivotHorizontal} ${pivotVertical})`);
    }
  }

  /**
   * PHASE needle position of a pair on the percentage scale, (correlation + 1) / 2: 1 (100 %) in phase, 0.5 (50 %) one
   * side only, 0 (0 %) fully out of phase (user, 2026-12-01: "100 % out of phase → 0").
   *
   * Why: the PHASE needle needs a position.
   */
  private static phasePosition(levels: [number, number], kind: 'stereo' | 'invert' | 'one'): number {
    const leftOn = levels[0] > -55, rightOn = levels[1] > -55;
    if (!leftOn && !rightOn) return 0;
    if (!(leftOn && rightOn) || kind === 'one') return 0.5;
    return kind === 'invert' ? 0 : 1;
  }

  /**
   * What a row carries, for its PHASE needle (live audio uses the engine's correlation).
   *
   * Why: the PHASE needle of each row.
   */
  private rowPhase(rowIndex: number, levels: [number, number], correlation: number | null): number {
    if (isPod33Row(rowIndex)) {
      const mode = (this.pod33Outputs[rowIndex - IN_POD33] ?? this.pod33Config).channelMode;
      return WebRouter.phasePosition(levels, mode === 'invert' ? 'invert' : mode === 'stereo' ? 'stereo' : 'one');
    }
    if (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged) {
      const bitBuddy = this.bitBuddyConfig;
      return WebRouter.phasePosition(levels, bitBuddy.bOff ? 'one' : bitBuddy.invert ? 'invert' : 'stereo');
    }
    if (correlation === null || (levels[0] <= -55 && levels[1] <= -55)) return 0;
    return Math.max(0, Math.min(1, (correlation + 1) / 2));
  }

  /**
   * The shared tab behind channel 2 (from the audio engine), or null when nothing is shared.
   *
   * Why: the strip of channel 2 names the tab.
   */
  get tabInfo(): BrowserTabInfo | null {
    const information = this.audio?.tabInfo;
    return information && information.live ? information : null;
  }

  /**
   * Name channel 2 after the shared tab and show its origin, format and live level. Why: the user sees what the shared tab
   * is.
   */
  private renderTabStrip(levels?: WebRouterLevels | null): void {
    const information = this.tabInfo;
    const key = information ? `${information.title}|${information.origin}|${information.sampleRate}|${information.channelCount}|${information.startedAt}` : '';
    if (key !== this.tabKey) {
      this.tabKey = key;
      this.tabPeak = -120;
      const kind = !information ? 'Browser Tab' : information.surface === 'browser' ? 'Tab' : information.surface === 'window' ? 'Window' : 'Screen';
      const name = information ? `${kind}: ${information.title}` : 'Browser Tab';
      this.setWhat(IN_TAB, information ? information.title : 'nothing shared');
      const row = this.container.querySelector('#wrRowName' + IN_TAB);
      if (row) { row.textContent = `${IN_TAB + 1}: ${name.length > 30 ? name.slice(0, 29) + '…' : name}`; (row as HTMLElement).title = information ? this.tabTooltip(information) : ''; }
      this.container.querySelectorAll<HTMLElement>(`[id="wrInStrip${IN_TAB}"]`).forEach((strip) => { strip.title = information ? this.tabTooltip(information) : `${INPUTS[IN_TAB].name} — ${INPUTS[IN_TAB].sub}`; });
    }
    if (!this.tabInformationElement) return;
    if (!information) { this.tabInformationElement.textContent = ''; return; }
    const live = this.activeInput === IN_TAB && levels?.dbfs;
    let levelText = '';
    if (live) {
      const peak = Math.max(levels!.dbfs![0], levels!.dbfs![1]);
      this.tabPeak = Math.max(peak, this.tabPeak - 0.15); // slow-falling peak hold
      levelText = ` · ${peak > -100 ? peak.toFixed(1) : '-∞'} dBFS (pk ${this.tabPeak > -100 ? this.tabPeak.toFixed(1) : '-∞'})`;
    }
    const fmt = [information.origin, information.sampleRate ? `${(information.sampleRate / 1000).toFixed(1)} kHz` : '', information.channelCount ? `${information.channelCount} ch` : '']
      .filter(Boolean).join(' · ');
    this.tabInformationElement.textContent = `${fmt}${levelText}`;
  }

  /**
   * Gives the tooltip of the shared tab: its origin, track, format, surface and start time.
   *
   * Why: the details of the tab are on hover, not on the screen.
   */
  private tabTooltip(information: BrowserTabInfo): string {
    const lines = [
      `Shared ${information.surface === 'browser' ? 'tab' : information.surface}: ${information.title}`,
      information.origin ? `Origin: ${information.origin}` : '',
      information.audioLabel ? `Audio track: ${information.audioLabel}` : '',
      information.sampleRate ? `Format: ${information.sampleRate} Hz · ${information.channelCount ?? '?'} ch` : '',
      information.width && information.height ? `Surface: ${information.width}×${information.height}` : '',
      `Shared since ${new Date(information.startedAt).toLocaleTimeString()}`,
    ];
    return lines.filter(Boolean).join('\n');
  }

  /** TAP flows behind the inputs: POD-33 AES1-4 (reference tone), Bit Buddy, the two receivers. */
  private static readonly SOURCE_FLOWS: Record<string, number[]> = {
        'wbs-flow-bit-spitter': [IN_BITBUDDY],
    'wbs-network-ams81': [7],
    'wbs-moip-ams81': [8],
  };
  /** The streams as received, every channel (the rows above route their AMS-81 fold) */
  private static readonly RECEIVER_FLOWS: Record<string, number> = { 'wbs-network-rx': 7, 'wbs-moip-rx': 8 };
  private outputChannels: Record<number, number[]> = {};
  /** Each MXL output's own flow: flow → output indexes (X67-1 … 6, in OUTPUTS' order) */
  private static readonly OUT_FLOWS: Record<string, number[]> = Object.fromEntries(
    [['wbs-flow-master-stereo', 'X67-1'], ['wbs-flow-ref-tone', 'X67-2'], ['wbs-flow-ref-tone-low', 'X67-3'], ['wbs-flow-bit-spitter', 'X67-4'],
      ['wbs-network-ams81', 'X67-5'], ['wbs-moip-ams81', 'X67-6']].map(([flow, tag]) => [flow, [OUTPUTS.findIndex((output) => output.tag === tag)]]));

  /**
   * Keep every source's level fresh: TAP flow meters (5 a second) and the sound card probe.
   *
   * Why: each input is always metered.
   */
  private listen(): void {
    const now = performance.now();
    if (!this.sourcesBusy && now - this.sourcesPolledAt > 200) {
      this.sourcesPolledAt = now;
      this.sourcesBusy = true;
      const drop = () => { for (const rowKey of Object.keys(this.sourceDecibels)) if (+rowKey !== IN_SOUNDCARD && +rowKey !== IN_TAB) delete this.sourceDecibels[+rowKey]; this.sourceChannels = {}; this.outputChannels = {}; };
      // heads and peak / RMS only (full= names no flow): the levels are all this reads, and the 60 min/max bins of
      // every flow were 645 kilobytes five times a second (2026-12-11 network capture); the same ask as the DATA view's, so one answer
      fetch(`${this.daemonUrl}/api/mxl/rings?bins=360&full=`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          drop();
          this.sourceChannels = {};
          this.outputChannels = {};
          // RMS dBFS → VU (0 VU = -18 dBFS, EBU (European Broadcasting Union) alignment)
          const vu = (channel: any) => (typeof channel?.rms_db === 'number' && channel.rms_db > -100 ? channel.rms_db + 18 : -60);
          for (const flow of reply?.flows ?? []) {
            const receiverRow = WebRouter.RECEIVER_FLOWS[flow.flow_id];
            if (receiverRow !== undefined && (flow.channels ?? []).length > 2) this.sourceChannels[receiverRow] = flow.channels.map(vu);
            // every metering point N channels: an output's flow, an input's flow, all channels
            const channelCount = (flow.channels ?? []).length;
            for (const outputIndex of WebRouter.OUT_FLOWS[flow.flow_id] ?? []) if (channelCount > 2) this.outputChannels[outputIndex] = flow.channels.map(vu);
            for (const rowIndex of WebRouter.SOURCE_FLOWS[flow.flow_id] ?? []) if (channelCount > 2 && receiverRow === undefined && !this.sourceChannels[rowIndex]) this.sourceChannels[rowIndex] = flow.channels.map(vu);
            const rows = [...(WebRouter.SOURCE_FLOWS[flow.flow_id] ?? []).filter((rowIndex) => ROW_RECEIVER[rowIndex] === undefined),
              ...Object.keys(ROW_RECEIVER).map(Number).filter((rowIndex) => ROW_FLOW(rowIndex) === flow.flow_id)];
            if (!rows.length) continue;
            const channels = flow.channels ?? [];
            // a 5.1 flow (the AMS-81's Lo/Ro, passed through) on a stereo VU: its ITU (International Telecommunication Union) fold, in power
            const power = (channel: any) => (typeof channel?.rms_db === 'number' && channel.rms_db > -100 ? 10 ** (channel.rms_db / 10) : 0);
            const fold = (front: number, surround: number) => { const sum = power(channels[front]) + 0.5 * power(channels[2]) + 0.5 * power(channels[surround]); return sum > 0 ? 10 * Math.log10(sum) + 18 : -60; };
            const levels: [number, number] = channels.length >= 6 ? [fold(0, 4), fold(1, 5)] : [vu(channels[0]), vu(channels[1] ?? channels[0])];
            rows.forEach((rowIndex) => { this.sourceDecibels[rowIndex] = levels; });
          }
        })
        .catch(drop)
        .finally(() => { this.sourcesBusy = false; });
    }
    this.probeSoundCard();
    this.probeTab();
  }

  /** Channel 2 keeps listening to the shared tab while another input plays (the share stays open). */
  private tabProbe: { context: AudioContext; analysers: AnalyserNode[]; stream: MediaStream } | null = null;
  /**
   * Keeps a small analyser on the shared tab (the share stays open) while another input plays.
   *
   * Why: the meter of channel 2 shows the tab while another input plays.
   */
  private probeTab(): void {
    const stream = this.audio?.tabStream?.() ?? null;
    if (this.tabProbe && this.tabProbe.stream !== stream) {
      void this.tabProbe.context.close();
      this.tabProbe = null;
      delete this.sourceDecibels[IN_TAB];
    }
    if (!stream) return;
    if (!this.tabProbe) {
      const context = new AudioContext();
      const split = context.createChannelSplitter(2);
      context.createMediaStreamSource(stream).connect(split);
      const an = [0, 1].map((channelIndex) => { const analyser = context.createAnalyser(); analyser.fftSize = 2048; split.connect(analyser, channelIndex); return analyser; });
      this.tabProbe = { context: context, analysers: an, stream };
    }
    const rms = (analyser: AnalyserNode) => {
      analyser.getFloatTimeDomainData(this.soundCardSamples);
      let sum = 0;
      for (let sampleIndex = 0; sampleIndex < this.soundCardSamples.length; sampleIndex++) sum += this.soundCardSamples[sampleIndex] * this.soundCardSamples[sampleIndex];
      const level = Math.sqrt(sum / this.soundCardSamples.length);
      return level > 1e-5 ? 20 * Math.log10(level) + 18 : -60;
    };
    const previous = this.sourceDecibels[IN_TAB] ?? [-60, -60];
    const smoothing = 0.12;
    const [left, right] = this.tabProbe.analysers;
    this.sourceDecibels[IN_TAB] = [previous[0] + (rms(left) - previous[0]) * smoothing, previous[1] + (rms(right) - previous[1]) * smoothing];
  }

  /**
   * Channel 1 listens to its sound card all the time (its own small analyser, not the meter's input).
   *
   * Why: the meter of channel 1 shows the sound card all the time.
   */
  private probeSoundCard(): void {
    const id = this.scDevice || 'default';
    if (this.soundCardProbe && this.soundCardProbe.id !== id) this.closeProbe();
    if (!this.soundCardProbe) {
      if (this.scOpening || this.scDenied || !navigator.mediaDevices?.getUserMedia) return;
      this.scOpening = true;
      navigator.mediaDevices.getUserMedia({ audio: { deviceId: this.scDevice ? { exact: this.scDevice } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } })
        .then((stream) => {
          const context = new AudioContext();
          const source = context.createMediaStreamSource(stream);
          const split = context.createChannelSplitter(2);
          source.connect(split);
          const an = [0, 1].map((channelIndex) => { const analyser = context.createAnalyser(); analyser.fftSize = 2048; split.connect(analyser, channelIndex); return analyser; });
          this.soundCardProbe = { context: context, analysers: an, stream, id };
          void this.loadSoundCards(); // names are readable now
        })
        .catch(() => { this.scDenied = true; })
        .finally(() => { this.scOpening = false; });
      return;
    }
    const rms = (analyser: AnalyserNode) => {
      analyser.getFloatTimeDomainData(this.soundCardSamples);
      let sum = 0;
      for (let sampleIndex = 0; sampleIndex < this.soundCardSamples.length; sampleIndex++) sum += this.soundCardSamples[sampleIndex] * this.soundCardSamples[sampleIndex];
      const level = Math.sqrt(sum / this.soundCardSamples.length);
      return level > 1e-5 ? 20 * Math.log10(level) + 18 : -60; // dBFS → VU, 0 VU = -18 dBFS
    };
    const [left, right] = this.soundCardProbe.analysers;
    const previous = this.sourceDecibels[IN_SOUNDCARD] ?? [-60, -60];
    const smoothing = 0.12; // about 300 milliseconds VU ballistics at 60 frames a second
    this.sourceDecibels[IN_SOUNDCARD] = [previous[0] + (rms(left) - previous[0]) * smoothing, previous[1] + (rms(right) - previous[1]) * smoothing];
  }

  /** Stops the sound card probe. Why: destroy and a new sound card stop the old one. */
  private closeProbe(): void {
    this.soundCardProbe?.stream.getTracks().forEach((track) => track.stop());
    void this.soundCardProbe?.context.close();
    this.soundCardProbe = null;
    delete this.sourceDecibels[IN_SOUNDCARD];
  }

  /** The level of each input, left and right, dBVU, as the meters show it. */
  private inputDecibels: [number, number][] = [];
  /**
   * Gives what the circuit board of an RX-8, an MP8 or a POD02 shows of its levels, or null for a module of another file.
   *
   * Why: the user holds the model number of any module for its board (XTM.WBSps.ca#164). An `RTR` output is a device of
   * the Tap, and its board meters the flows of that device; the others have their levels only here.
   */
  private boardOf(module: HTMLElement): Held | null {
    const top = module.closest('.wr-mod-top');
    if (!top) return null;
    const column = module.dataset.outCol === undefined ? -1 : +module.dataset.outCol;
    if (isRouterColumn(column)) return { copy: column - OUT_ROUTER + 1 };
    const dbfs = (decibels: number): number => (decibels <= -60 ? -120 : decibels - 18); // 0 VU = -18 dBFS
    const levels = (): ReturnType<NonNullable<Extra['levels']>> => {
      if (column < 0) {
        const off = this.container.classList.contains('wr-tap-off'); // with no Tap the lower rows are not there
        const all = this.inputDecibels.map((levels, rowIndex) => (off && rowIndex >= IN_POD33 ? -120 : dbfs(Math.max(...levels))));
        return { online: true, in: all, out: all, from: 'INPUTS', to: 'INPUTS' };
      }
      const rows = INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => this.matrix[rowIndex][column] && this.canRoute(rowIndex, column));
      return {
        online: true, from: rows.map((rowIndex) => INPUTS[rowIndex].name).join(' + '), to: OUTPUTS[column].name,
        in: rows.length ? [0, 1].map((channelIndex) => dbfs(Math.max(...rows.map((rowIndex) => this.inputDecibels[rowIndex]?.[channelIndex] ?? -60)))) : null,
        out: (this.outputDecibels[column] ?? [-60, -60]).map(dbfs),
      };
    };
    return { open: () => Promise.resolve({ parts: () => ({}), levels }) };
  }

  /** Per-frame hook: move needles from the host's live levels. Why: the host calls it on each frame. */
  render(levels?: WebRouterLevels | null): void {
    if (!this.built || !isShown(this.container)) return; // lazy: the needles move only while the router is on screen
    const vuLeft = levels?.vuDb ? levels.vuDb[0] : -60;
    const vuRight = levels?.vuDb ? levels.vuDb[1] : -60;
    const needles = this.needles;
    if (this.externalSource !== this.wasExternal) { this.wasExternal = this.externalSource; this.refresh(); }
    // on screen as the IntersectionObserver says (no layout read: the frame's other meters write before this runs, so
    // an offsetWidth here forced a layout every frame; XTM#70, a trace 2026-12-11: 2 071 of them, 4.5 s)
    const mirrorShown = isShown(this.container.querySelector<HTMLElement>('.wr-part-2'));
    this.renderTabStrip(levels);

    // Each input's own level: generators from their settings, the playing source from the engine.
    this.listen();
    // Every input is always listening: its own level, whether it is playing or not.
    const rowDecibels = INPUTS.map((_, rowIndex): [number, number] => {
      // A POD-33 output has signal only while the POD-33 runs (if it glows it goes)
      if (ROW_RECEIVER[rowIndex] !== undefined) return this.sourceDecibels[rowIndex] ?? [-60, -60];
      if (isPod33Row(rowIndex)) return this.pod33On[rowIndex - IN_POD33] ? this.pod33Decibels(rowIndex - IN_POD33) : [-60, -60];
      if (this.sourceDecibels[rowIndex]) return this.sourceDecibels[rowIndex];
      if (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged) return this.bitBuddyDecibels();
      if (rowIndex === this.activeInput && !this.externalSource && (rowIndex !== IN_TAB || this.tabInfo)) return [vuLeft, vuRight];
      return [-60, -60];
    });
    this.inputDecibels = rowDecibels;
    const correlation = typeof levels?.phaseCorrelation === 'number' ? levels.phaseCorrelation : null;
    const rowPhases = rowDecibels.map((levels, rowIndex) => this.rowPhase(rowIndex, levels, rowIndex === this.activeInput ? correlation : null));
    rowDecibels.forEach((levels, rowIndex) => this.setMeter(needles.inputLeft[rowIndex], needles.inputRight[rowIndex], levels[0], levels[1], needles.inputPhase[rowIndex], rowPhases[rowIndex]));
    // the mirror's needles only while the second rack shows (lazy)
    if (mirrorShown) rowDecibels.forEach((levels, rowIndex) => this.setMeter(needles.mirrorLeft[rowIndex], needles.mirrorRight[rowIndex], levels[0], levels[1], needles.mirrorPhase[rowIndex], rowPhases[rowIndex]));
    this.drawChannelBars();
    this.fallbackTick(rowDecibels);
    // A connected crosspoint's red LED glows while signal goes through it (if it glows it goes; user, 2026-12-03)
    if (!this.crosspointKeys.length || !this.crosspointKeys[0].isConnected || !this.crosspointKeys[this.crosspointKeys.length - 1].isConnected) this.crosspointKeys = [...this.container.querySelectorAll<HTMLElement>('.wr-matrix-btn[data-row]')];
    this.crosspointKeys.forEach((button) => {
      const rowIndex = +button.dataset.row!, outputIndex = +button.dataset.col!;
      const levels = rowDecibels[rowIndex];
      button.classList.toggle('wr-signal', this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex) && !this.outMutes[outputIndex] && Math.max(levels[0], levels[1]) > -50);
    });
    // An output hears the power sum of the inputs routed to it, so each meter shows its own inputs.
    const sumDecibels = (levels: number[]) => {
      const power = levels.reduce((total, level) => total + (level > -60 ? Math.pow(10, level / 10) : 0), 0);
      return power > 0 ? 10 * Math.log10(power) : -60;
    };

    OUTPUTS.forEach((_, outputIndex) => {
      const dim = (this.outDims[outputIndex] ? -20 : 0)
        + (outputIndex === OUT_SPEAKERS ? 20 * Math.log10(Math.max(1e-3, this.speakerLevel)) : 0);
      let levels: [number, number] = [-60, -60];
      if (!this.outMutes[outputIndex]) {
        // X67-2 sends reference 1's own flow; X67-3 the low tone (always running)
        if (outputIndex === OUT_POD33 && this.pod33On[0]) levels = this.pod33Decibels(0);
        else if (outputIndex === OUT_POD33_LOW) levels = [0, 0];
        else if (outputIndex === OUT_BITS && this.bitBuddyEngaged) {
          // The transmitter's L channel blinks on the Bit Spitter's about 0.5 s cycle
          const bits = this.bitBuddyDecibels();
          levels = [Math.floor(Date.now() / 520) % 2 === 1 ? -60 : bits[0], bits[1]];
        }
        else {
          const routed = INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex));
          if (routed.length) levels = [sumDecibels(routed.map((rowIndex) => rowDecibels[rowIndex][0])), sumDecibels(routed.map((rowIndex) => rowDecibels[rowIndex][1]))];
          else if (this.externalSource && outputIndex < METERS) levels = [vuLeft, vuRight]; // an MXL flow drives the meters directly
        }
        levels = [clampDecibels(levels[0] + dim), clampDecibels(levels[1] + dim)];
      }
      this.outputDecibels[outputIndex] = levels;
      // an output's phase: its live routed input's (the first), or the engine's for an MXL feed
      const source = INPUTS.map((_, rowIndex) => rowIndex).find((rowIndex) => this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex));
      const outputPhase = this.outMutes[outputIndex] || (levels[0] <= -55 && levels[1] <= -55) ? 0
        : source !== undefined ? rowPhases[source] : correlation !== null ? Math.max(0, Math.min(1, 0.75 + 0.25 * correlation)) : 0;
      this.setMeter(needles.outputLeft[outputIndex], needles.outputRight[outputIndex], levels[0], levels[1], needles.outputPhase[outputIndex], outputPhase);
    });
  }
}
