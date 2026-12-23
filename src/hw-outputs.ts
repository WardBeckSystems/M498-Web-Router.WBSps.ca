/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * `HW` OUT: each sound card output of the host (PipeWire sinks, from GET /api/hw of the Tap), and what each one listens
 * to. The rows are the outputs of the Tap to hardware (`HW` 1 Speakers, `HW` 2 Cue/HP: the `HW` columns of the router) and
 * the hardware inputs. The columns are the hardware outputs. Each lit crosspoint is a real PipeWire loopback that the
 * Tap makes or breaks (POST /api/hw). The grid looks as the main matrix.
 *
 * Why a separate file: the hardware grid is one job, with its own API (Application Programming Interface). web-router.ts mounts it.
 */

import type { ApiTarget } from '../../src/app/api-hover';
import { shownEvery, putVar } from '../../src/modules/visible-loop';

/** One hardware output in GET /api/hw. Why: the columns of the grid. */
interface HardwareOutput { name: string; label: string; card?: string; card_name?: string; state: string; virtual: boolean; default: boolean }
/** One source in GET /api/hw (an output of the Tap, a bus or a hardware input). Why: the rows of the grid. */
interface HardwareSource { name: string; label: string; tag?: string; card?: string; card_name?: string; detail?: string; kind: 'out' | 'bus' | 'input' }
/** One PipeWire loopback in GET /api/hw. Why: a lit crosspoint. */
interface HardwareLink { module: string; source: string; sink: string; tap: boolean }
/** The reply of GET /api/hw. Why: `show` draws the grid from it. */
interface HardwareStatus { outputs: HardwareOutput[]; sources: HardwareSource[]; links: HardwareLink[] }

/** The `HW` OUT module at the end of the routing bay (hidden: each output has its M475A in the Monitoring rack). Why: web-router.ts mounts the grid in it. */
export const HARDWARE_OUTPUT_MODULE = `<section class="wbs-mod wr-hw-mod" aria-label="Hardware outputs">
            <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M498</span></div><div class="wbs-mod-does">HW OUT</div>
            <div class="wr-hw-card"></div>
          </section>`;

/** Escapes text for HTML (HyperText Markup Language). Why: device names go into innerHTML. */
const escapeText = (text: string) => text.replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));

/** Gives a short name of an output: "GP104 High Definition Audio Controller Digital Stereo (HDMI 2)" → "HDMI 2". Why: the column heads are narrow. */
function shortOut(output: HardwareOutput): string {
  const bracketed = output.label.match(/\(([^)]+)\)\s*$/);
  if (bracketed) return bracketed[1];
  return output.label.replace(/\b(High Definition Audio Controller|Analog Stereo|Digital Stereo)\b/g, '').replace(/\s+/g, ' ').trim() || output.name;
}

/** Gives the name of a sound card as ALSA (Advanced Linux Sound Architecture) lists it ("`HDA` NVidia"); the port is added only when a card has several. Why: the heads must tell the cards apart. */
function cardName(output: HardwareOutput | HardwareSource, all: (HardwareOutput | HardwareSource)[]): string {
  if (!output.card_name) return output.label;
  const shared = all.filter((other) => other.card === output.card).length > 1;
  return shared ? `${output.card_name} · ${shortOut(output as HardwareOutput)}` : output.card_name;
}

/** The `HW` OUT grid: its poll, its meters and its crosspoints. Why: the router mounts one in the routing bay or its own tab. */
export class HardwareOutputs {
  private status: HardwareStatus | null = null;
  private key = '';
  /** Lazy: the poll and the meters run only while on screen (these functions stop them). */
  private stops: Array<() => void> = [];
  private busy = false;

  /** Makes the grid in `el`. `levelOf("HW 1")` gives [L, R] in VU (Volume Unit) decibels (0 VU = −18 dBFS): the meters of `HW` 1 / `HW` 2 of the router. Why: web-router.ts makes it. */
  constructor(private element: HTMLElement, private daemonUrl: string, private levelOf?: (tag: string) => [number, number] | null) {}

  /** Moves the small meter pairs of the `HW` 1 / `HW` 2 rows from the output meters of the router. Why: the rows show their level. */
  private meterTick(): void {
    if (!this.levelOf) return;
    this.element.querySelectorAll<HTMLElement>('[data-hw-bar]').forEach((bar) => {
      const levels = this.levelOf!(bar.dataset.hwBar!);
      bar.querySelectorAll<HTMLElement>('i').forEach((segment, channel) => {
        const level = levels ? levels[channel] : -60;
        putVar(segment, 'width', `${+Math.max(0, Math.min(100, ((level + 40) / 43) * 100)).toFixed(1)}%`); // −40 … +3 VU
        segment.classList.toggle('hot', level > 0);
      });
    });
  }

  /** Connects the clicks and starts the poll (each 2.5 s) and the meters while on screen. Why: web-router.ts calls it one time. */
  mount(): this {
    this.element.addEventListener('click', (domEvent) => {
      const button = (domEvent.target as HTMLElement).closest<HTMLButtonElement>('[data-hw-src]');
      if (button) this.toggle(button.dataset.hwSrc!, button.dataset.hwSink!, !button.classList.contains('connected'));
    });
    // Poll only while the router is on screen (the grid is hidden until it has contents).
    this.stops.push(shownEvery(this.element.parentElement ?? this.element, 2500, () => this.load()));
    this.stops.push(shownEvery(this.element, 33, () => this.meterTick()));
    return this;
  }

  /** Stops the poll and the meters. Why: the router calls it when it removes the grid. */
  destroy(): void { this.stops.forEach((stop) => stop()); this.stops = []; }

  /** Gives a crosspoint as the Tap takes it (POST /api/hw), for the API card that a resting pointer opens (the router registers it). Why: the API hover. */
  apiOf(element: Element): ApiTarget | null {
    if (!this.element.contains(element)) return null;
    const button = element as HTMLElement;
    if (!button.matches('button[data-hw-src]')) return null;
    const source = button.dataset.hwSrc!, sink = button.dataset.hwSink!;
    const st = this.status;
    const on = button.classList.contains('connected'), link = st?.links.find((link) => link.source === source && link.sink === sink);
    const match = st?.sources.find((candidate) => candidate.name === source), out = st?.outputs.find((output) => output.name === sink);
    const outName = out ? (out.card_name ? cardName(out, st!.outputs) : shortOut(out)) : sink;
    return {
      module: 'HW OUT', does: 'Every sound card output on the host, and what each listens to: a lit crosspoint is a PipeWire loopback the TAP makes',
      control: `${match?.label ?? source} → ${outName}`, value: on ? `linked${link?.tap ? ' (TAP speaker leg)' : ''}` : 'open', range: 'on: true | false',
      method: 'POST', path: '/api/hw', body: { source, sink, on: !on }, read: '/api/hw → links[] (source, sink)',
    };
  }

  /** Gets GET /api/hw. Why: the poll calls it; `show` draws the reply. */
  private load(): void {
    if (this.busy) return;
    fetch(`${this.daemonUrl}/api/hw`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then((st: HardwareStatus) => this.show(st))
      .catch(() => this.show(null));
  }

  /** Makes or breaks one loopback (POST /api/hw). Why: a click on a crosspoint calls it. */
  private toggle(source: string, sink: string, on: boolean): void {
    this.busy = true;
    fetch(`${this.daemonUrl}/api/hw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, sink, on }),
    })
      .then((response) => response.json())
      .then((st: HardwareStatus) => { if (st && st.outputs) this.show(st); })
      .catch(() => {})
      .finally(() => { this.busy = false; });
  }

  /** Draws the grid again when the status changed. Why: `load` calls it with each reply. */
  private show(st: HardwareStatus | null): void {
    const key = JSON.stringify(st);
    if (key === this.key) return;
    this.key = key;
    this.status = st;
    if (!st) {
      this.element.innerHTML = `<div class="wr-hw-off">Hardware outputs appear when the TAP is running (localhost:8467).</div>`;
      return;
    }
    const linked = (source: string, sink: string) => st.links.find((link) => link.source === source && link.sink === sink);
    const head = st.outputs.map((output, index) => `
      <th class="wr-grid-out-head wr-hw-out" scope="col" title="${escapeText(output.label)}\n${escapeText(output.name)}${output.default ? '\nDefault output' : ''}">
        <div class="wr-strip wr-out-strip${output.state === 'RUNNING' ? ' selected' : ''}">
          <div class="wr-strip-top">
            <span class="wr-strip-tag wr-pill-out">${output.card ? `card ${escapeText(output.card)}` : `HW ${index + 1}`}</span>
            <span class="wr-strip-name">${escapeText(output.card_name ? cardName(output, st.outputs) : shortOut(output))}</span>
            <span class="wr-hw-led${output.state === 'RUNNING' ? ' on' : ''}" aria-label="${output.state}"></span>
          </div>
        </div>
      </th>`).join('');
    const rows = st.sources.map((source) => `
      <tr class="wr-grid-row">
        <th class="wr-grid-in wr-hw-src" scope="row" title="${escapeText(source.label)}${source.detail ? '\n' + escapeText(source.detail) : ''}\n${escapeText(source.name)}">
          <span class="wr-strip-tag wr-pill-${source.kind === 'out' ? 'hw' : source.kind === 'bus' ? 'sys' : 'mic'}">${source.kind === 'out' ? escapeText(source.tag || 'HW') : source.kind === 'bus' ? 'BUS' : source.card ? `card ${escapeText(source.card)}` : 'IN'}</span>
          <span class="wr-strip-name">${escapeText(source.kind === 'input' ? cardName(source, st.sources) : source.label)}</span>
          ${source.kind === 'out' && this.levelOf ? `<span class="wr-hw-bar" data-hw-bar="${escapeText(source.tag || '')}" aria-hidden="true"><i></i><i></i></span>` : ''}
        </th>
        ${st.outputs.map((output) => {
          const link = linked(source.name, output.name);
          // A sound card never receives itself (that is a feedback loop): no crosspoint.
          if (source.kind === 'input' && source.card && source.card === output.card) return '<td class="wr-td-crosspoint"></td>';
          return `<td class="wr-td-crosspoint"><button type="button" class="wr-matrix-btn${link ? ' connected' : ''}"
            data-hw-src="${escapeText(source.name)}" data-hw-sink="${escapeText(output.name)}"
            title="${escapeText(source.label)} → ${escapeText((output.card_name ? cardName(output, st.outputs) : shortOut(output)))}${link?.tap ? ' (TAP speaker leg)' : ''}"
            aria-label="${escapeText(source.label)} to ${escapeText((output.card_name ? cardName(output, st.outputs) : shortOut(output)))}" aria-pressed="${link ? 'true' : 'false'}"><span class="wr-matrix-led"></span></button></td>`;
        }).join('')}
      </tr>`).join('');
    this.element.innerHTML = `
      <table class="wr-matrix-table wr-grid wr-hw-grid" aria-label="Hardware outputs: sources down, sound card outputs across">
        <thead>
          <!-- Only modules: one wide source module, a tall skinny module per sound card output -->
          <tr class="wr-mod-top" aria-hidden="true"><th class="wr-grid-in"><div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M498</span></div></th>${st.outputs.map(() => '<th><i class="wbs-screw"></i></th>').join('')}</tr>
          <tr><th class="wr-grid-corner wr-hw-corner"></th>${head}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr class="wr-mod-foot" aria-hidden="true"><td><div class="wr-pair-names">SOURCES</div><i class="wbs-screw"></i></td>${st.outputs.map(() => '<td><i class="wbs-screw"></i></td>').join('')}</tr></tfoot>
      </table>`;
  }
}
