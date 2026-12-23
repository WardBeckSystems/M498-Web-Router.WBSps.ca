/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The INPUTS of the router (it was the M498; user, 2026-12-08: "call this meter MP8", "the M498 should be a RX8"), two
 * modules: the RX-8 (screens) and the MP8 (meters) (user, 2026-12-04: "the M498 should be two modules... meters evenly
 * spaced … then DOT matrix two line to describe each source"). Each input has a two-line red dot-matrix screen, then
 * its meter, one VU (Volume Unit) for each row.
 *
 * Why a separate file: the markup and the layout of the input modules are one job. The grid of the router
 * (web-router.ts) puts the two cells of each input at the head of its row of crosspoints.
 */

import type { RouterChannel } from './types';
import { FAN_COLUMNS, IN_COLOURS, IN_SOUNDCARD, INPUTS, isReceiverRow } from './kit';
import { setDotName } from '../../src/views/xtm/lib/dot-name';
import { aliasHtml } from './rx8';

/**
 * The heads of the two modules (user, 2026-12-08: "call this meter MP8", "the M498 should be a RX8 … it's an 8
 * channel"): the screens module is an RX-8 (eight inputs, picked and named as the RX-8 of the receivers), the meters
 * module is the MP8.
 *
 * Why: the grid starts with these heads.
 */
export const M498_TOP = `<th class="wr-grid-inn"><div class="dv-m498-top"><span>WBS</span><i class="dv-screw"></i><span>RX-8</span></div></th>
                <th class="wr-grid-inm"><div class="dv-m498-top"><span>WBS</span><i class="dv-screw"></i><span>MP8</span></div></th>`;

/** The foot of the MP8: INPUTS and the screws. Why: the grid ends with it. */
export const M498_FOOT = `<td class="wr-grid-inn"><div class="wr-pair-names">INPUTS</div><i class="dv-screw"></i></td><td class="wr-grid-inm"><i class="dv-screw"></i></td>`;

/**
 * Gives the two cells of input `idx`: its screen and its meter (`meter`: the markup of the VU, given what goes on its
 * bezel: the yellow alias, user 2026-12-08: "the Dot Matrix that is yellow should be on top of the meter bezel").
 *
 * Why: the screen is an input selector, as the RX-8 lines (user, 2026-12-06: "these shall now become input selector" …
 * "just like the receivers"): the red picker (what feeds the input: the sound card, the shared tab, the tone, the
 * pattern, the stream) and below it the yellow alias, 8 characters on the dot keyboard, the name of the input
 * everywhere (router, M475A keys, transmitters, the INPUT captions of the meter). The tag and the name stay in the
 * markup, hidden, for the code that writes them.
 */
export function model498Cells(channel: RouterChannel, index: number, _art: boolean, meter: (tag: string) => string): string {
  const who = `${channel.tag} ${channel.name}`;
  const pick = isReceiverRow(index)
    ? `<select class="wr-in-pick" data-dm-rows="2" data-dm-cols="10" data-rx-pick="${index}" data-in-pick="${index}" aria-label="${who}: the stream it receives"><option value="">${channel.name}</option></select>`
    : index === IN_SOUNDCARD
      ? `<select class="wr-in-pick" data-dm-rows="2" data-dm-cols="10" data-sc-pick data-in-pick="${index}" aria-label="${who}: the device"><option value="">Default input</option></select>`
      : `<select class="wr-in-pick" data-dm-rows="2" data-dm-cols="10" data-in-pick="${index}" aria-label="${who}: what feeds it"><option value="">${channel.name}</option></select>`;
  return `<th class="wr-grid-inn wr-grid-two" scope="row">
        <div class="wr-strip wr-in-strip wr-in-sel" id="wrInStrip${index}" data-in-idx="${index}" style="--in-c:${IN_COLOURS[index] ?? '#888'}" title="${channel.name} — ${channel.sub}\nAlways listening: its meter shows the source. Click to play it.">
          <div class="wr-strip-top" hidden>
            <span class="wr-strip-tag wr-pill-${channel.pill}" style="background-color:${IN_COLOURS[index] ?? ''}">${channel.tag}</span>
            <span class="wr-strip-name" id="wrInName${index}">${channel.name}</span>
          </div>
          ${pick}
          <div class="wr-chbars" data-chbars="${index}" hidden title="${isReceiverRow(index) ? "Every channel received (the VU shows the AMS-81's fold, what routes)" : 'Every channel of this input (shown when it has more than two)'}"></div>
        </div>
      </th>
      <td class="wr-grid-inm wr-grid-two"><div class="wr-in-meter" id="wrInMeter${index}" data-in-idx="${index}" title="${channel.name}: its meter. Click to play it.">${meter('')}</div></td>`;
}

/**
 * Puts `text` on the second line of input `row` (the picker of a sound card stays above it, invisible, to choose the
 * device).
 *
 * Why: the screen tells what feeds the input.
 */
export function setWhat(container: HTMLElement, row: number, text: string): void {
  const element = container.querySelector<HTMLElement>('#wrInWhat' + row);
  if (!element) return;
  let screen = element.querySelector<HTMLElement>(':scope > .wr-what-dm');
  if (!screen) { screen = document.createElement('span'); screen.className = 'wr-what-dm'; element.prepend(screen); }
  setDotName(screen, text, FAN_COLUMNS);
}

/**
 * Spreads the screens and the meters of the MP8 (user, 2026-12-05: "the text here can fan out and have a line fanning
 * to the vu meter"; 2026-12-08: "the inputs and meters spaced out", "larger meters"): the screen and the VU of each
 * input side by side, evenly down the whole module, from below its head to above its foot. Each VU is as tall as the
 * spacing allows (--wr-fan-h). The wire of each VU then curves back to its own row of crosspoints (drawPartWires).
 *
 * Why: the user asked for large meters with lines to their screens. It gives the lines from each screen to its VU.
 */
export function fanScreens(container: HTMLElement, relative: (rectangle: DOMRect) => { left: number; right: number; top: number; bottom: number }, isLive: (row: number) => boolean): string[] {
  const top = container.querySelector('.wr-mod-top');
  const foot = container.querySelector('tfoot');
  if (!top || !foot) return [];
  const rows = INPUTS.map((_, row) => row).filter((row) => (container.querySelector(`#wrInStrip${row}`)?.closest('tr') as HTMLElement | null)?.offsetHeight);
  // The last VU goes down to the foot screw of the MP8 (user, 2026-12-09: "move them all down so the bottom meter kisses the screw").
  const screw = foot.querySelector('.wr-grid-inm .dv-screw');
  const topBox = relative(top.getBoundingClientRect()).bottom + 2, screwBox = screw ? relative(screw.getBoundingClientRect()).top - 1 : relative(foot.getBoundingClientRect()).top - 2;
  const count = Math.max(1, rows.length);
  // The VUs are as large as the module allows (user, 2026-12-08: "larger and overlapping … as close to the screw as
  // needed"): the first below the screw of the head, the last above the screw of the foot.
  // No name box on the VU (user, 2026-12-09: "delete the overly on the meter"): meter('') above.
  // One straight column, with no overlap (user, 2026-12-09: "make this a single row"; it was a zigzag).
  const firstCell = container.querySelector<HTMLElement>(`#wrInMeter${rows[0]}`)?.closest('td') as HTMLElement | null;
  // As wide as the MP8 module allows (user, 2026-12-09: "bigger meters"), not as its narrower cell: the VU is centred
  // on the cell and goes past it (web-router.css).
  const wide = (firstCell ? firstCell.clientWidth : 175) - 4;
  // The short VU (4:3, cropped: user, 2026-12-09 "can we crop these an redice the padding"): as tall as the spacing.
  const height = Math.max(24, Math.min(150, wide * 0.7, (screwBox - topBox) / count - 2));
  const step = count > 1 ? (screwBox - topBox - height) / (count - 1) : 0;
  const swing = 0;
  if (container.style.getPropertyValue('--wr-fan-h') !== `${height.toFixed(0)}px`) container.style.setProperty('--wr-fan-h', `${height.toFixed(0)}px`);
  // Three passes, not a forced layout for each row and each write (XTM (Ward-Beck XTM console)#67, a trace 2026-12-11: approximately 0.7 s for each
  // draw of the router).
  // 1. Read: the header cell of each row and the cell of its meter (they do not move: only their contents move).
  const at = rows.map((row) => {
    const strip = container.querySelector<HTMLElement>(`#wrInStrip${row}`)!;
    const meter = container.querySelector<HTMLElement>(`#wrInMeter${row}`);
    const mc = meter?.closest('td');
    return { r: row, strip, meter, cell: relative(strip.closest('th')!.getBoundingClientRect()), mcell: meter && mc ? relative(mc.getBoundingClientRect()) : null, want: 0 };
  });
  // 2. Write: each screen and its VU to its place.
  // With space to spare (few inputs, the VU at its largest), each goes beside its own row of crosspoints, not spread
  // to the head and the foot (user, 2026-12-09: "when it's just the two of them the top meter does not need to be spaced up there").
  const spare = (screwBox - topBox) / count - 2 > height;
  at.forEach((meter, index) => {
    const { cell, mcell } = meter;
    meter.want = spare ? Math.max(topBox + height / 2, Math.min(screwBox - height / 2, (cell.top + cell.bottom) / 2)) : topBox + height / 2 + index * step;
    meter.strip.style.transform = `translateY(${(meter.want - (cell.top + cell.bottom) / 2).toFixed(1)}px)`;
    if (meter.meter && mcell) {
      meter.meter.style.transform = `translate(${(index % 2 ? swing : -swing).toFixed(1)}px, ${(meter.want - (mcell.top + mcell.bottom) / 2).toFixed(1)}px)`;
      // The upper meter is over the lower one: its bezel (the yellow alias) is on top.
      meter.meter.style.zIndex = String(3 + count - index);
    }
  });
  // 3. Read: where each screen and VU face are now, and the line between them.
  const lines: string[] = [];
  for (const { r: row, strip, want } of at) {
    const face = meterFace(container, row, relative);
    if (!face) continue;
    const stripBox = relative(strip.getBoundingClientRect());
    const fromHorizontal = stripBox.right, fromVertical = want, toHorizontal = face.left - 2, toVertical = (face.top + face.bottom) / 2, middleHorizontal = (fromHorizontal + toHorizontal) / 2;
    lines.push(`<path class="wr-fan${isLive(row) ? ' live' : ''}" style="stroke:${IN_COLOURS[row] ?? '#888'}" d="M${fromHorizontal.toFixed(1)},${fromVertical.toFixed(1)}C${middleHorizontal.toFixed(1)},${fromVertical.toFixed(1)} ${middleHorizontal.toFixed(1)},${toVertical.toFixed(1)} ${toHorizontal.toFixed(1)},${toVertical.toFixed(1)}"/>`);
  }
  return lines;
}

/**
 * Gives the VU face of input `r` (the drawn meter, not the box around it: its SVG (Scalable Vector Graphics) fills the box at the shape of its
 * viewBox).
 *
 * Why: the wires start at the face, not at the box.
 */
export function meterFace(container: HTMLElement, row: number, relative: (rectangle: DOMRect) => { left: number; right: number; top: number; bottom: number }) {
  const svg = [...container.querySelectorAll<SVGSVGElement>(`#wrInMeter${row} svg`)].find((element) => element.getBoundingClientRect().width > 4);
  if (!svg) return null;
  const box = svg.getBoundingClientRect(), viewBox = svg.viewBox?.baseVal;
  const widthFactor = viewBox?.width && viewBox.height ? Math.min(box.width, (box.height * viewBox.width) / viewBox.height) : box.width;
  return relative(new DOMRect(box.left + (box.width - widthFactor) / 2, box.top, widthFactor, box.height));
}
