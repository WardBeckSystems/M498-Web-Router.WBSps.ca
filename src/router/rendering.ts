/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 8 of 10: the rendering: the markup of the grid and the display of each change of state.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: VU (Volume Unit), XTM (Ward-Beck XTM console).
 */

import type { RouterChannel } from '../types';
import { clampDecibels, renderSquareMeterPair } from '../vu-meter';
import { installKnobDefs } from '../../../src/modules/insert-rack';
import { INPUTS, OUTPUTS, OUT_SPEAKERS, OUT_CUE, RACK_COLUMNS, IN_POD33, SPEAKERS, OUT_ROUTER, isRouterColumn } from '../kit';
import { M498_TOP, M498_FOOT, model498Cells } from '../m498';
import { outputTop, outputFoot, crosspointCells, outputCell } from '../output-module';
import type { Extra, Held } from '../../../src/modules/board-parts';
import { HardwareOutputs, HARDWARE_OUTPUT_MODULE } from '../hw-outputs';
import { RouterWires } from './wires';

/** The router up to here: the rendering: the markup of the grid and the display of each change of state. Why: see the top of this file. */
export abstract class RouterRendering extends RouterWires {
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
  protected mountHardwareGrid(): void {
    const card = this.hardwareElement?.querySelector<HTMLElement>('.wr-hw-card');
    if (!card || this.hardware) return;
    this.hardware = new HardwareOutputs(card, this.daemonUrl, (tag) =>
      tag === 'HW 1' ? this.outputDecibels[OUT_SPEAKERS] ?? null : tag === 'HW 2' ? this.outputDecibels[OUT_CUE] ?? null : null).mount();
  }

  /** Gives the markup of the two router racks. Why: mount puts this markup in the container. */
  protected renderHtml(): string {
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
          ${part(1, RACK_COLUMNS[0])}
          ${part(2, RACK_COLUMNS[1])}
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
  protected drawChannelBars(): void {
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
  protected queueWires(): void {
    if (this.wireFrame) return;
    this.wireFrame = requestAnimationFrame(() => { this.wireFrame = 0; this.drawWires(); });
  }

  /**
   * Gives what the circuit board of an RX-8, an MP8 or a POD02 shows of its levels, or null for a module of another file.
   *
   * Why: the user holds the model number of any module for its board (XTM.WBSps.ca#164). An `RTR` output is a device of
   * the Tap, and its board meters the flows of that device; the others have their levels only here.
   */
  protected boardOf(module: HTMLElement): Held | null {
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

  // Declared here, made in a later part of the router.
  protected abstract pod33Decibels(outputIndex?: number): [number, number];
  protected abstract setMeter(left: Element | undefined, right: Element | undefined, decibelsLeft: number, decibelsRight: number, phaseNeedle?: Element | null, phase?: number): void;
  protected abstract rowPhase(rowIndex: number, levels: [number, number], correlation: number | null): number;
  protected abstract outputChannels: Record<number, number[]>;
}
