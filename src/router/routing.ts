/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 4 of 10: the routing: crosspoints, input selection, back-up sources, undo and presets.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 */

import type { RouterLink } from '../types';
import { INPUTS, OUTPUTS, METERS, OUT_SPEAKERS, OUT_CUE, IN_POD33, IN_BITBUDDY, IN_SOUNDCARD, isPod33Row, isReceiverRow, isRouterColumn, ROW_FLOW, ROW_RECEIVER } from '../kit';
import { PRESETS, cloneMatrix } from '../presets';
import { footLine } from '../../../src/app/foot-line';
import { noteChange } from '../../../src/app/recent-changes';
import { RouterTapClient } from './tap-client';
import { UNDO_STEPS, POD_ON_KEY } from './constants';

/** The router up to here: the routing: crosspoints, input selection, back-up sources, undo and presets. Why: see the top of this file. */
export abstract class RouterRouting extends RouterTapClient {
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
  protected paintFallback(): void {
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
  protected fallbackTick(rowDecibels: [number, number][]): void {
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

  /** Does a change that a hand asked for on output `col`, and keeps it when the source changed. Why: undoRoute puts it back. */
  protected handRoute(column: number, change: () => void): void {
    const before = this.fedBy(column);
    change();
    const after = this.fedBy(column);
    if (after === before) return;
    this.undoSteps.push({ column, before, after });
    if (this.undoSteps.length > UNDO_STEPS) this.undoSteps.shift();
    this.noteRoute(column, before, after);
  }

  /** Puts a route change of output `column` in the list of recent changes (XTM (Ward-Beck XTM console) issue 328). */
  private noteRoute(column: number, before: number, after: number): void {
    const source = (row: number) => (row >= 0 ? this.inputName(row) : 'OFF');
    noteChange(`ROUTE · ${OUTPUTS[column]?.name ?? ''}`, source(before), source(after));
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
  protected sayRoute(row: number, column: number, what: string, spokenHint = ''): void {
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
      this.noteRoute(column, after, before);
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
  protected route(row: number, column: number, on: boolean): void {
    if (on) this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = rowIndex === row; });
    else this.matrix[row][column] = false;
  }

  /**
   * Presets may list several sources per output: keep one (the selected input, else the first).
   *
   * Why: an output takes one input.
   */
  protected exclusive(prefer?: number): void {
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
  protected toggleOut(kind: 'mute' | 'dim', outputIndex: number): void {
    const flags = kind === 'mute' ? this.outMutes : this.outDims;
    flags[outputIndex] = !flags[outputIndex];
    if (outputIndex === OUT_SPEAKERS || outputIndex === OUT_CUE) {
      if (kind === 'mute') this.syncMonitor();
      else this.audio?.setMonitorVolume(this.monitorGain());
    }
    this.refresh();
  }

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

  // Declared here, made in a later part of the router.
  protected abstract loadSoundCards(): Promise<void>;
}
