/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * An output module (POD02): one output, its VU at the top and below it one key for each input, one lit (user,
 * 2026-12-08: "each module chooses one of those 8"). A wire runs from the input up to the meter. Eight to a rack.
 *
 * Why a separate file: the markup of an output module is one job, apart from the routing (web-router.ts), which
 * calls these functions.
 */

import type { RouterChannel } from './types';
import { chinHtml, tapeStore } from '../../src/modules/masking-tape';
import { GRID_COLUMNS, IN_COLOURS, OUTPUTS, OUT_CUE, OUT_POD33_LOW, SHORT_OUT, isRouterColumn } from './kit';

/**
 * Gives the head of the module of output `a`: a screw and the model POD02 (user, 2026-12-06: "called these switchers
 * POD02 switchers").
 *
 * Why: each output module starts with this head.
 */
export const outputTop = (a: number): string => `<th class="wr-pair${a >= OUT_CUE ? ' wr-tap-only' : ''}" data-out-col="${a}"${isRouterColumn(a) ? '' : ' data-card="Router Meter Output"'}><div class="dv-m498-top"><span>WBS</span><i class="dv-screw"></i><span>POD02</span></div></th>`;

/** Gives the foot of the module of output `a`: its OFF key, its tag and name, then a screw. Why: each output module ends with it. */
export const outputFoot = (a: number, pod33LowHz: 400 | 100 = 400): string => `<td class="wr-out-foot wr-pair${a >= OUT_CUE ? ' wr-tap-only' : ''}">${outputTagRow(OUTPUTS[a], a, pod33LowHz)}<i class="dv-screw"></i></td>`;

/**
 * Gives the OFF key of an output (product review S10, XTM#51).
 *
 * Why: a lit crosspoint pushed again does nothing, so this key below the last crosspoint empties an output. It is
 * never lit (if it glows it goes), and it is disabled while the output is empty.
 */
export const offKey = (a: number): string =>
  `<button type="button" class="wr-matrix-btn wr-off-btn" data-off-col="${a}" disabled title="${OUTPUTS[a].name}: OFF (Ctrl+Z: the last route back)" aria-label="${OUTPUTS[a].name} off">OFF</button>`;

/**
 * Gives the tag (MTR 1 … / RTR 1 …) and the name of an output, at the foot of the module, between the last key and the
 * screw (user, 2026-12-08: "the MTR and RTR can be between the last button and the bottom screw"; it was on the black
 * of the VU).
 *
 * Why: each output module shows what it is.
 */
export function outputTagRow(c: RouterChannel, idx: number, pod33LowHz: 400 | 100): string {
  const tag = c.pill === 'mxl'
    ? `<button type="button" class="wr-strip-tag wr-pill-mxl wr-btn-open-flow" data-open-flow="${idx}" title="Open the ${c.name} MXL transmitter">${c.tag}</button>`
    : `<span class="wr-strip-tag wr-pill-${c.pill}">${c.tag}</span>`;
  return `<div class="wr-out-footbar"><div class="wr-strip-top wr-out-tagrow">${tag}${outName(idx, pod33LowHz)}</div></div>`;
}

/**
 * Gives the crosspoints of input `idx`, one for each column of `cols` (the eight of a rack), lit in the colour of the
 * input.
 *
 * Why: each row of the grid has one key for each output.
 */
export function crosspointCells(c: RouterChannel, idx: number, cols: number[] = GRID_COLUMNS): string {
  return cols.map((col) => [OUTPUTS[col], col] as const).map(([o, col]) => `
      <td class="wr-td-crosspoint wr-p1${col >= OUT_CUE ? ' wr-tap-only' : ''}">
        <button type="button" class="wr-matrix-btn" data-row="${idx}" data-col="${col}" style="--in-c:${IN_COLOURS[idx] ?? '#888'}" title="${c.name} → ${o.name} (Ctrl+Z: the last route back)" aria-label="${c.name} to ${o.name}" aria-pressed="false">
          <span class="wr-matrix-led"></span>
        </button>
        <!-- FALL BACK WHEN SILENT, light grey to the right of the crosspoint (user, 2026-12-09: "a second row called
             fall back when silent", "to the right of the main button", "should be light grey") -->
        <button type="button" class="wr-fb-btn" data-fb-row="${idx}" data-fb-col="${col}" title="${c.name}: ${o.name}'s FALL BACK WHEN SILENT (its input quiet 3 s → this one, back when it returns)" aria-label="${c.name} as ${o.name}'s fall back when silent" aria-pressed="false"><span class="wr-matrix-led"></span></button>
      </td>`).join('');
}

/**
 * Gives the name of an output beside the tag of its meter (the 400 Hz name switches 400 / 100 Hz; an MXL name opens its
 * flow).
 *
 * Why: the output modules and the API card show it.
 */
export function outName(idx: number, pod33LowHz: 400 | 100): string {
  const c = OUTPUTS[idx];
  return idx === OUT_POD33_LOW
    ? `<button type="button" class="wr-strip-name wr-btn-hz" data-low-hz="1" id="wrLowHz" title="Switch POD-33 400 Hz / 100 Hz">${pod33LowHz} Hz</button>`
    : c.pill === 'mxl'
      ? `<button type="button" class="wr-strip-name wr-btn-open-flow" data-open-flow="${idx}" title="Open the ${c.name} MXL transmitter">${SHORT_OUT[idx]}</button>`
      : `<span class="wr-strip-name">${SHORT_OUT[idx]}</span>`;
}

/**
 * The tapes on the black of the output meters (user, 2026-12-08: "ditto this... masking tape"): a click on the black
 * puts one on.
 *
 * Why: the user can label an output by hand.
 */
export const outTapes = tapeStore('xtm.router');

/** Gives the meter of a module: the square VU of the output with its tag and name on the black of the case. Why: each output module shows its level. */
export function outputCell(c: RouterChannel, idx: number, cell: 'th' | 'td', _pod33LowHz: 400 | 100, meter: (overlay: string) => string): string {
  return `
    <${cell} class="wr-grid-out-head wr-grid-out wr-pair${idx >= OUT_CUE ? ' wr-tap-only' : ''}"${cell === 'th' ? ' scope="colgroup"' : ''}>
      <div class="wr-strip wr-out-strip" id="wrOutStrip${idx}" title="${c.name} — ${c.sub}">
        <!-- its tag and name are at the module's foot (outputTagRow) -->
        <!-- its masking tape stuck on the VU's glass, across the foot of the window under the needles' sweep (user,
             2026-12-12: "i would like masking tape to be on top of the meter movement"): no bezel under the window, so
             the keys' row 1 comes up under the meter ("then the row 1 buttons can move up") -->
        <!-- the tape starts with its tag written on (MTR 1 = the meter's INPUT 1, RTR 5 = router out 5; product audit
             2026-12-10: unnamed outputs had to be hovered); what a hand writes replaces it, written empty it comes back -->
        ${meter(chinHtml(outTapes, `out${idx}`, c.tag, '', true))}
        <!-- OFF left of the tape (user, 2026-12-13: "move the off to the left of the screen and shuffle all buttons
             downward"): the keys' rows take the foot it left -->
        ${offKey(idx)}
        ${c.pill === 'mxl' ? `<div class="wr-chbars" data-outch="${idx}" hidden title="Every channel it sends, shown when it has more than two"></div>` : ''}
      </div>
    </${cell}>`;
}
