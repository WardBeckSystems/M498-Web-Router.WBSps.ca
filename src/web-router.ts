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
 * panels: a host can make those with setPod33 / setPod33Configuration / setBitBuddy / setBitBuddyConfiguration / onChange.
 *
 * Why this file: it holds the WebRouter class: it makes the router, mounts it and wires its events. The rest of the class is
 * in router/, one job in each file (state, generators, Tap client, routing, receivers, API card, wires, rendering,
 * meters), each part extending the one before. The markup of the modules (m498.ts,
 * output-module.ts, receiver.ts, rx8.ts, ams81.ts, hw-outputs.ts), the presets (presets.ts) and the data (kit.ts,
 * types.ts) are in their own files. The XTM (Ward-Beck XTM console) (src/) and the demo (demo/main.ts) use it through index.ts.
 * Acronyms: API (Application Programming Interface).
 */


import type { WebRouterOptions } from './types';
import { installKnobDefs } from '../../src/modules/insert-rack';
import { setDotName } from '../../src/views/xtm/lib/dot-name';
import { registerApiHover } from '../../src/app/api-hover';
import { INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW, NAME_COLUMNS, IN_TAB, ROW_RECEIVER, saveRowReceiver } from './kit';
import { PRESETS } from './presets';
import { tapBase } from '../../src/core/tap-base';
import { gridKeys, keepGridFocus } from './grid-keys';
import { showMoreStreams } from './receiver';
import { outTapes } from './output-module';
import { chinClick } from '../../src/modules/masking-tape';
import { boardSource } from '../../src/modules/board-parts';
import { Receive8 } from './rx8';
import { RouterMeters } from './router/meters';
import { IN_ALIAS_KEY } from './router/constants';

export { INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW } from './kit';
export type { ReceiverStream } from './receiver';

/**
 * The router: 8 inputs × 16 outputs, its generators (POD-33, Bit Spitter), its receivers, its meters and its wires.
 *
 * Why: the XTM, its tabs and its other modules use one router object for all routing state.
 */
export class WebRouter extends RouterMeters {
  readonly container: HTMLElement;

  /** The RX-8 (eight receivers, folded and sent in the background), first in the receivers tab */
  protected readonly eightReceivers: Receive8;

  /**
   * Makes the router in `container` and reads the picks that this browser kept (receivers, sound card, aliases).
   *
   * Why: the host makes one router and mounts it.
   */
  constructor(container: HTMLElement, options: WebRouterOptions = {}) {
    super();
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
    this.eightReceivers = new Receive8({
      daemonUrl: () => this.daemonUrl,
      all: () => this.allStreams(),
      streams: () => this.announcedStreams,
      mxl: () => this.mxlStreams,
      body: (slot, reference, label) => ({ ...this.receiverBody(7, reference), slot, label }),
      changed: () => { this.receiverKey = ''; this.renderReceivers(); this.renderWhat(); },
      channels: (reference) => Object.keys(RECEIVERS).filter((rowKey) => reference && this.receiverChoice[+rowKey] === reference).map((rowKey) => +rowKey),
      assign: (row, reference) => this.setReceiver(row, reference),
    });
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
}
