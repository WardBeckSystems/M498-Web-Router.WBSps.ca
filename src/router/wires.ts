/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 7 of 10: the wires drawn from each input to the outputs that it feeds.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: VU (Volume Unit).
 */

import { INPUTS, OUTPUTS, GRID_COLUMNS, PAIR_SIDE } from '../kit';
import { fanScreens, meterFace } from '../m498';
import { outTapes } from '../output-module';
import { RouterApiCard } from './api-card';

/** The router up to here: the wires drawn from each input to the outputs that it feeds. Why: see the top of this file. */
export abstract class RouterWires extends RouterApiCard {
  /**
   * The signal flow, drawn: each made crosspoint gets a wire from its input strip, left to right along the row to the
   * crosspoint, then up the column to the output, in the input's channel colour. Wires pass behind the other
   * crosspoints (broken around their buttons).
   *
   * Why: the user sees the signal flow.
   */
  protected drawWires(): void {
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
      if (outTapes.colours[`out${column}`]) continue;
      const rowIndex = INPUTS.findIndex((_, inputIndex) => this.matrix[inputIndex]?.[column] && this.canRoute(inputIndex, column));
      const tag = rowIndex < 0 ? null : wrap.querySelector<HTMLElement>(`#wrInStrip${rowIndex} .wr-strip-tag`);
      const colour = tag ? getComputedStyle(tag).backgroundColor : '';
      if (!colour) { tape.style.removeProperty('--tape'); tape.removeAttribute('data-dark'); continue; }
      tape.style.setProperty('--tape', colour);
      const colourParts = colour.match(/\d+(\.\d+)?/g)?.map(Number) ?? [255, 255, 255];
      tape.toggleAttribute('data-dark', 0.299 * colourParts[0] + 0.587 * colourParts[1] + 0.114 * colourParts[2] < 110);
    }
  }
}
