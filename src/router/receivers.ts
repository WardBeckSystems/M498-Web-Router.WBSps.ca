/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 5 of 10: the receivers and the input pickers: received streams, sound cards, input names and the AMS-81 fold-downs.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: SAP (Session Announcement Protocol), RAVENNA (RAVENNA audio-over-IP technology), MXL (Media eXchange Layer), API (Application Programming Interface).
 */

import type { BitBuddySettings } from '../types';
import { setDotName, setDotAlarm, clearDotAlarm } from '../../../src/views/xtm/lib/dot-name';
import { shownEvery, shownFrames } from '../../../src/modules/visible-loop';
import { INPUTS, RECEIVERS, FAN_COLUMNS, OUT_REPEATER, IN_POD33, IN_BITBUDDY, IN_TAB, IN_SOUNDCARD, isPod33Row, isReceiverRow, OUT_ROUTER, ROUTER_OUTPUTS, ROW_RECEIVER, saveRowReceiver } from '../kit';
import { wireAms81, renderAms81 } from '../ams81';
import { receiverPickerHtml, mxlListed } from '../receiver';
import { setWhat } from '../m498';
import { receiveModules, renderAlias, askAlias } from '../rx8';
import { escapeMarkup } from '../../../src/core/escape-markup';
import { RouterRouting } from './routing';
import { IN_ALIAS_KEY, POD_FREQUENCIES, BIT_PATTERNS } from './constants';

/** The router up to here: the receivers and the input pickers: received streams, sound cards, input names and the AMS-81 fold-downs. Why: see the top of this file. */
export abstract class RouterReceivers extends RouterRouting {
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
    this.eightReceivers.attach(element.querySelector<HTMLElement>('.wr-rx-pair')!);
    const lineOf = (slot: string) => +slot.slice(2) - 1; // rx3 → line 2
    wireAms81(element, {
      ams81: () => this.ams81,
      ams81Memory: () => this.amsMemory,
      choice: (slot) => this.eightReceivers.lines()[lineOf(slot)]?.reference ?? '',
      postAms: (body) => this.postAms(body),
      renderAms: () => this.renderAms(),
      receive: (slot, reference) => this.eightReceivers.assign(lineOf(slot), reference),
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

  /**
   * The receivers' lines for another view's receiver key (DISCOVERY, product audit 2026-12-10: a found stream to a receiver
   * in two clicks): receiver 1 … 16, each its name (alias, else what it receives) and whether it receives already.
   *
   * Why: DISCOVERY sends a found stream to a receiver.
   */
  receiveLineList(): { line: number; name: string; busy: boolean; reference: string }[] {
    return this.eightReceivers.lines();
  }

  /**
   * Line `lineIndex` (0 … 15) receives a found stream: by its announced name when the pickers list it (an AES67 / SAP
   * session), else by its SDP (Session Description Protocol) (RAVENNA, NMOS (Networked Media Open Specifications)). The reference taken, or null (no RX-8, nothing to receive by).
   *
   * Why: DISCOVERY sends a found stream to a receiver in two clicks.
   */
  receiveFound(lineIndex: number, name: string, sdp: string): string | null {
    const reference = this.announcedStreams.some((stream) => stream.id === name) ? name : sdp.trim().startsWith('v=') ? sdp.trim() : '';
    if (!reference) return null;
    this.eightReceivers.assign(lineIndex, reference);
    return reference;
  }

  /**
   * The router's names on red dot-matrix screens (user, 2026-12-04: "red DOT MATRIX … 16 chars").
   *
   * Why: the names show as the screens of the modules.
   */
  protected dotNames(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>('.wr-grid .wr-strip-name').forEach((element) => setDotName(element, element.textContent ?? '', FAN_COLUMNS));
    this.renderWhat();
  }

  /**
   * Type input `row`'s alias on the dot keyboard; it names the input everywhere from then on.
   *
   * Why: the user names each input.
   */
  protected renameInput(row: number): void {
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
   * The receiver lines that receive: [line, stream reference, name].
   *
   * Why: the input pickers list them.
   */
  private receiverLines(): [number, string, string][] {
    return this.eightReceivers.picks().map((pick) => [pick.line, pick.reference, pick.name]);
  }

  /**
   * What any input can receive (user, 2026-12-09: `"i want to be able to rx anything"`): the RX-8's lines, every stream.
   *
   * Why: each input can receive a stream.
   */
  private receiverOptions(row: number): string {
    const lines = this.receiverLines();
    // the row's own line kept listed while it receives, even before the TAP names it
    const own = ROW_RECEIVER[row];
    const shownLines = own !== undefined && !lines.some(([lineIndex]) => lineIndex === own) ? [[own, '', `RX ${own + 1}`] as [number, string, string], ...lines] : lines;
    return (shownLines.length ? `<optgroup label="RECEIVERS">${shownLines.map(([lineIndex, , name]) => `<option value="rx8:${escapeMarkup(lineIndex)}">RX ${escapeMarkup(lineIndex + 1)} ${escapeMarkup(name)}</option>`).join('')}</optgroup>` : '')
      // the announced AES67 / SAP streams under their heading; the MXL flows behind "More…" (product audit 2026-12-10)
      + (this.announcedStreams.length ? `<optgroup label="AES67 / SAP">${this.announcedStreams.map((stream) => `<option value="rxs:${escapeMarkup(stream.id)}">${escapeMarkup(this.streamName(stream.id) ?? stream.name ?? stream.id)}</option>`).join('')}</optgroup>` : '')
      + (mxlListed() ? (this.mxlStreams.length ? `<optgroup label="MXL">${this.mxlStreams.map((stream) => `<option value="rxs:${escapeMarkup(stream.id)}">${escapeMarkup(this.streamName(stream.id) ?? stream.name ?? stream.id)}</option>`).join('')}</optgroup>` : '')
        : this.mxlStreams.length ? `<option value="__more">More: ${this.mxlStreams.length} MXL flows…</option>` : '');
  }

  /**
   * Input `row` receives: an RX-8 line (rx8:n), or a stream (rxs:reference) taken by the RX-8 line under the row (line row +
   * 1).
   *
   * Why: a pick of a stream on an input starts its receiver.
   */
  protected receiveOn(row: number, value: string): void {
    let lineIndex: number;
    if (value.startsWith('rx8:')) lineIndex = +value.slice(4);
    else {
      lineIndex = row;
      this.eightReceivers.assign(lineIndex, value.slice(4));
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
  protected pickInput(row: number, value: string): void {
    if (row === IN_TAB) {
      if (value === '__share') { this.audio?.connectSystemAudio('browser', true); this.selectInput(IN_TAB); }
    } else if (isPod33Row(row)) {
      if (value !== '') this.setPod33Output(row - IN_POD33, { freq: +value, freqR: undefined });
    } else if (row === IN_BITBUDDY) {
      if (value) this.setBitBuddyConfiguration({ pattern: value as BitBuddySettings['pattern'] });
    }
    this.inPickKey = '';
    this.renderWhat();
  }

  /**
   * The M498's selectors (their lists, when what they offer changed) and the aliases under them.
   *
   * Why: the selectors follow what the Tap offers.
   */
  protected renderInPicks(): void {
    const bitBuddy = this.bitBuddyConfiguration;
    const key = JSON.stringify([this.tabInformation?.title ?? '', this.pod33Outputs, bitBuddy.pattern, bitBuddy.tone, bitBuddy.fileName ?? '', ROW_RECEIVER, this.allStreams().map((stream) => stream.id), this.receiverLines()]);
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
    const hertzText = (frequency: number) => (!frequency ? 'Silence' : frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`);
    const bitBuddy = this.bitBuddyConfiguration;
    {
      // (a selector drawn since the lists were last made is filled too: the router redraws its markup)
      if (document.activeElement === picker || (!fresh && picker.dataset.filled)) return;
      picker.dataset.filled = '1';
      let options: [string, string][] = [], current = '';
      if (rowIndex === IN_TAB) {
        options = [['tab', this.tabInformation?.title || 'Nothing shared'], ['__share', 'Share a tab…']];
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
      picker.innerHTML = options.map(([value, label]) => `<option value="${escapeMarkup(value)}">${escapeMarkup(label)}</option>`).join('') + this.receiverOptions(rowIndex);
      picker.value = current;
    }
  }

  /**
   * Line 2 of an input's screen: what feeds it, without its name again (the receivers' is their stream, set by
   * renderRx).
   *
   * Why: the screens tell what feeds each input.
   */
  protected renderWhat(): void {
    this.renderInPicks();
    INPUTS.forEach((_, rowIndex) => {
      if (isReceiverRow(rowIndex)) return;
      // receiving: the RX-8 line's name
      if (ROW_RECEIVER[rowIndex] !== undefined) { const line = this.receiverLines().find(([lineIndex]) => lineIndex === ROW_RECEIVER[rowIndex]); this.setWhat(rowIndex, `RX ${ROW_RECEIVER[rowIndex] + 1} ${line?.[2] ?? ''}`.trim()); return; }
      if (rowIndex === IN_TAB) { this.setWhat(rowIndex, this.tabInformation?.title || 'nothing shared'); return; }
      const what = this.sourceName(rowIndex);
      const name = INPUTS[rowIndex].name;
      this.setWhat(rowIndex, rowIndex === IN_SOUNDCARD && what === name ? 'Default input' : what.startsWith(name) ? what.slice(name.length).trim() || '—' : what);
    });
  }

  /** Put `text` on input `row`'s second line (the M498's screen). Why: renderWhat and the receivers call it. */
  protected setWhat(row: number, text: string): void {
    setWhat(this.container, row, text);
  }

  /**
   * Channel 1's list: every sound card input the browser offers (names appear once audio is allowed).
   *
   * Why: the user picks the sound card of channel 1.
   */
  protected async loadSoundCards(): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.scInputs = devices
        .filter((device) => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default' && device.deviceId !== 'communications')
        .map((device, deviceIndex) => ({ id: device.deviceId, label: device.label || `Input ${deviceIndex + 1}` }));
    } catch { this.scInputs = []; }
    this.container.querySelectorAll<HTMLSelectElement>('[data-sc-pick]').forEach((picker) => this.fillScPick(picker));
  }

  /** One channel 1 selector (both racks' M498s): the sound cards. Why: each M498 has the same sound card picker. */
  protected fillScPick(picker: HTMLSelectElement): void {
    if (document.activeElement === picker) return;
    const known = this.scInputs.some((device) => device.id === this.scDevice);
    // A sound card's outputs show up as "Monitor of …" inputs: listed as outputs to tap
    const isOut = (label: string) => /^monitor of /i.test(label);
    const inputs = this.scInputs.filter((device) => !isOut(device.label));
    const outputs = this.scInputs.filter((device) => isOut(device.label) && !/internal/i.test(device.label)); // not the TAP's internal buses
    const option = (device: { id: string; label: string }, label = device.label) => `<option value="${escapeMarkup(device.id)}">${escapeMarkup(label)}</option>`;
    picker.innerHTML = '<option value="">Default input</option>'
      + (this.scDevice && !known ? `<option value="${escapeMarkup(this.scDevice)}">(not connected)</option>` : '')
      + (inputs.length ? `<optgroup label="Inputs">${inputs.map((device) => option(device)).join('')}</optgroup>` : '')
      + (outputs.length ? `<optgroup label="Outputs (tap what a card plays)">${outputs.map((device) => option(device, '▶ ' + device.label.replace(/^monitor of /i, ''))).join('')}</optgroup>` : '')
      + this.receiverOptions(IN_SOUNDCARD);
    picker.value = ROW_RECEIVER[IN_SOUNDCARD] !== undefined ? `rx8:${ROW_RECEIVER[IN_SOUNDCARD]}` : this.scDevice;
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
  protected startReceiver(rowIndex: number): void {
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
  protected receiverBody(rowIndex: number, reference: string): Record<string, unknown> {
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
  protected renderAms(): void {
    if (!this.receiversElement) return;
    renderAms81(this.receiversElement, this.ams81, (slot) => this.eightReceivers.lineState(+slot.slice(2) - 1), this.amsMemory);
  }

  /**
   * Receiver rows: the stream list and what the TAP says about each one. Why: the pickers and the screens follow the
   * streams and the Tap.
   */
  protected renderReceivers(): void {
    // the grid or the receivers tab: either can be built first (both are built on first show, XTM.WBSps.ca#39)
    if (!this.built && !this.receiversElement) return;
    // The data tab's marks: ● METER = on the meters (test point), ⇄ ROUTED = the other receiver listens to it
    const pointOf = (id: string) => (id.startsWith('mxl:') ? `mxl|${id.slice(4)}` : `aoip|${id}`);
    const live = Object.keys(RECEIVERS).filter((rowKey) => this.receiverStatus[+rowKey]?.active && this.receiverStatus[+rowKey]?.reference).map((rowKey) => [+rowKey, this.receiverStatus[+rowKey].reference!] as const);
    const marks = (rowIndex: number, id: string) => [pointOf(id) === this.meterPoint ? '● METER' : '', live.some(([otherRow, reference]) => otherRow !== rowIndex && reference === id) ? '⇄ ROUTED' : ''].filter(Boolean).join(' ');
    const all = this.allStreams();
    const picks = this.eightReceivers.picks();
    const key = JSON.stringify([all, this.receiverChoice, this.meterPoint, live, picks]);
    const fresh = key !== this.receiverKey;
    this.receiverKey = key;
    this.eightReceivers.render();
    for (const rowKey of Object.keys(RECEIVERS)) {
      const rowIndex = +rowKey;
      const current = this.receiverChoice[rowIndex] ?? '';
      // the router row's picker (the M498's input selector): the receivers' lines by alias first, then every stream
      for (const picker of this.container.querySelectorAll<HTMLSelectElement>(`[data-rx-pick="${rowIndex}"]`)) {
        if (!fresh || document.activeElement === picker) continue;
        const receiverGroup = picks.length ? `<optgroup label="RECEIVERS">${picks.map((pick) => `<option value="${escapeMarkup(pick.reference)}">RX ${pick.line + 1} ${escapeMarkup(pick.name)}</option>`).join('')}</optgroup>` : '';
        picker.innerHTML = receiverPickerHtml(all, this.announcedStreams, this.mxlStreams, current, (id) => marks(rowIndex, id)).replace(/<option value="">[^<]*<\/option>/, (firstOption) => firstOption + receiverGroup);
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
}
