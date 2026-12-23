/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The VU (Volume Unit) meters of the router strips (SVG (Scalable Vector Graphics)): one face, one scale, three needles on the same pivot. L is black, R is
 * red, PHASE is green (full scale in phase, half out of phase, at rest with nothing). No scale numbers, channel
 * letters or VU legend.
 *
 * Why a separate file: the meter art is one job, apart from the routing (web-router.ts). Used by web-router.ts, m498.ts,
 * output-module.ts, receiver.ts and the XTM (Ward-Beck XTM console; through index.ts: vuDecibelsToAngle, renderArtMeterPair, renderMeterPair,
 * artTemplate, PIVOT_LEFT, PIVOT_VERTICAL).
 */
import { squareVuSvg, sqvuNeedle, dialAngle } from '../../src/modules/square-vu';

/** The pivot x of the L and R needles (they share one face). Why: the needles turn about it. */
export const PIVOT_LEFT = 50;
/** The pivot x of the R needle (the same face as L). Why: the needles turn about it. */
export const PIVOT_RIGHT = 50;
/** The pivot y of the needles. Why: the needles turn about it. */
export const PIVOT_VERTICAL = 53;

/** The radius of the scale arc. Why: the ticks and the arcs use it. */
const ARC_RADIUS = 40;
/** The length of the needle. Why: the L and R needles use it; PHASE is 0.6 of it. */
const NEEDLE = 45;
/** The scale ticks, in decibels. Why: the face draws one tick for each. */
const TICKS = [-20, -10, -5, 0, 3];

/**
 * Gives the needle angle for `db` (−42° at rest … +42° full scale), with the VU law referenced to +3.
 *
 * Why: each meter of the router moves its needles with this law.
 */
export function vuDecibelsToAngle(decibels: number): number {
  if (decibels <= -55 || !isFinite(decibels)) return -42;
  const power = Math.pow(10, (Math.max(-40, Math.min(3, decibels)) - 3) / 20);
  return -42 + 84 * Math.max(0, Math.min(1.05, power));
}

/** Clamps `db` to −60 … +3 (a value that is not finite gives −60). Why: the meters take only this range. */
export const clampDecibels = (decibels: number): number => Math.max(-60, Math.min(3, isFinite(decibels) ? decibels : -60));

/** Gives a point on a circle about the pivot, at angle `a` (degrees from vertical). Why: the ticks and arcs use it. */
function polar(cx: number, radius: number, angle: number): string {
  const radians = (angle * Math.PI) / 180;
  return `${(cx + radius * Math.sin(radians)).toFixed(1)} ${(PIVOT_VERTICAL - radius * Math.cos(radians)).toFixed(1)}`;
}

/** Gives the SVG of the face: bezel, face, arcs, ticks and three needles. Why: `renderMeterPair` uses it. */
function meterFace(leftId: string, rightId: string, cx: number): string {
  const a20 = vuDecibelsToAngle(-20), a0 = vuDecibelsToAngle(0), a3 = vuDecibelsToAngle(3);
  const ticks = TICKS.map((decibels) => {
    const angle = vuDecibelsToAngle(decibels);
    return `<path d="M ${polar(cx, ARC_RADIUS, angle)} L ${polar(cx, ARC_RADIUS + 5, angle)}" class="${decibels >= 0 ? 'wr-meter-tick-red' : 'wr-meter-tick'}" />`;
  }).join('');
  const needle = (id: string, channel: 'l' | 'r' | 'p') => `
      <g id="${id}" class="wr-needle-group" transform="rotate(-42 ${cx} ${PIVOT_VERTICAL})">
        <line x1="${cx}" y1="${PIVOT_VERTICAL}" x2="${cx}" y2="${PIVOT_VERTICAL - (channel === 'p' ? NEEDLE * 0.6 : NEEDLE)}" class="wr-meter-needle wr-meter-needle-${channel}" />
      </g>`;
  return `
    <g class="wr-meter-subgroup">
      <rect x="${cx - 47}" y="1" width="94" height="58" rx="4" class="wr-meter-bezel" />
      <rect x="${cx - 45}" y="3" width="90" height="54" rx="3" class="wr-meter-face" />
      <path d="M ${polar(cx, ARC_RADIUS, a20)} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${polar(cx, ARC_RADIUS, a0)}" class="wr-meter-arc-norm" />
      <path d="M ${polar(cx, ARC_RADIUS, a0)} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${polar(cx, ARC_RADIUS, a3)}" class="wr-meter-arc-over" />
      ${ticks}${needle(leftId.replace('NeedleL', 'NeedleP'), 'p')}${needle(rightId, 'r')}${needle(leftId, 'l')}
      <circle cx="${cx}" cy="${PIVOT_VERTICAL}" r="3" class="wr-meter-hub" />
    </g>`;
}

/** Gives the strip VU (SVG) of input or output `idx`. Why: the strips show the level of each input and output. */
export function renderMeterPair(prefix: string, index: number): string {
  return `
    <div class="wr-theme-meters-wrap" title="L black · R red">
      <svg class="wr-theme-meter-svg" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        ${meterFace(`${prefix}NeedleL${index}`, `${prefix}NeedleR${index}`, PIVOT_LEFT)}
      </svg>
    </div>`;
}

/**
 * The meter of a host, shown small on each strip (bezel, face, lamps): the router copies its SVG (without the needle)
 * into each strip and draws its own L / R needles.
 *
 * Why: the strips can look as the meter of the theme.
 */
export interface MeterArt {
  /** The id of the meter group of the host. */
  href: string;
  /** The id of the needle in it, left out of the copies. */
  needle: string;
  /** The viewBox around the whole meter, with the housing: x y w h. */
  box: [number, number, number, number];
  /** The pivot and the length of the needle, in the units of the host. */
  pivot: [number, number];
  length: number;
  /** The glass window: the needles are clipped to it, so that they never cross the bezel. */
  window: [number, number, number, number, number];
  /** The needle law of the host: VU decibels (0 = 0 VU, +3 = full scale) → degrees from vertical. */
  angle: (decibels: number) => number;
  /** The id of a housing drawn outside the meter group (for example the bezel of a skin), copied in behind it. */
  under?: string;
}

/** Gives the meter of the host, small, with the two needles of this strip (L black, R red). Why: a theme can give its own meter art. */
export function renderArtMeterPair(prefix: string, index: number, art: MeterArt, overlay = ''): string {
  const [bx, by, boxWidth, boxHeight] = art.box;
  const [pivotHorizontal, pivotVertical] = art.pivot;
  const [windowHorizontal, wy, windowWidth, windowHeight, windowRadius] = art.window;
  const rest = art.angle(-60).toFixed(1);
  const clip = `${prefix}Win${index}`;
  const needle = (id: string, channel: 'l' | 'r' | 'p') => `
        <g id="${id}" class="wr-needle-group" transform="rotate(${rest} ${pivotHorizontal} ${pivotVertical})">
          <line x1="${pivotHorizontal}" y1="${pivotVertical}" x2="${pivotHorizontal}" y2="${pivotVertical - (channel === 'p' ? art.length * 0.8 : art.length)}" class="wr-art-needle wr-art-needle-${channel}" vector-effect="non-scaling-stroke"/>
        </g>`;
  return `
    <div class="wr-theme-meters-wrap wr-art-meter" title="L black · R red">
      <svg class="wr-theme-meter-svg" viewBox="${bx} ${by} ${boxWidth} ${boxHeight}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <clipPath id="${clip}"><rect x="${windowHorizontal}" y="${wy}" width="${windowWidth}" height="${windowHeight}" rx="${windowRadius}"/></clipPath>
        <g class="wr-art-slot" pointer-events="none"></g>
        <g clip-path="url(#${clip})">${needle(`${prefix}NeedleP${index}`, 'p')}${needle(`${prefix}NeedleR${index}`, 'r')}${needle(`${prefix}NeedleL${index}`, 'l')}</g>
      </svg>
      ${overlay ? `<div class="wr-art-tag">${overlay}</div>` : ''}
    </div>`;
}

/**
 * Gives the meter of the host as a template for the strips: a deep copy without its needle and without ids (clip paths
 * and gradients then use the host's own, which have the same geometry).
 *
 * Why: `renderArtMeterPair` fills its slot with this copy.
 */
export function artTemplate(art: MeterArt): { source: Element; template: Element } | null {
  const source = document.getElementById(art.href);
  if (!source) return null;
  const meter = source.cloneNode(true) as Element;
  meter.querySelector(`#${CSS.escape(art.needle)}`)?.remove();
  const housing = art.under ? document.getElementById(art.under)?.cloneNode(true) as Element | undefined : undefined;
  let template = meter;
  if (housing) {
    template = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    template.append(housing, meter);
  }
  template.querySelectorAll('title').forEach((tick) => tick.remove());
  for (const node of [template, ...Array.from(template.querySelectorAll('*'))]) {
    node.removeAttribute('id');
    node.removeAttribute('data-btn');
    node.classList.remove('xtm-btn');
  }
  return { source, template };
}

/**
 * Gives the meter of the router strips (user, 2026-12-07: "we should use the little black meter for these"): the small
 * square VU (square-vu.ts) with three needles on its pivot: L black, R red, PHASE green and shorter. `overlay` (the tag
 * and name of the output) is on the black of the case below the window ("put the DOTS over top of the black").
 *
 * Why: each input and output strip uses this meter.
 */
export function renderSquareMeterPair(prefix: string, index: number, overlay = '', short: boolean | 'crop' = false): string {
  const needles = sqvuNeedle('wr-sq-needle', '#16a34a', 110, `${prefix}NeedleP${index}`)
    + sqvuNeedle('wr-sq-needle', '#d92929', 167, `${prefix}NeedleR${index}`)
    + sqvuNeedle('wr-sq-needle', '#1c1c1e', 167, `${prefix}NeedleL${index}`);
  return `
    <div class="wr-theme-meters-wrap wr-sq-meter ir-vusq${short === 'crop' ? ' wr-sq-crop' : short ? ' wr-sq-short' : ''}" title="L black · R red · PHASE green">
      ${squareVuSvg(needles, short)}
      ${overlay ? `<div class="wr-sq-tag">${overlay}</div>` : ''}
    </div>`;
}

/** The pivot of the needles of the square VU (200, 252). Why: web-router.ts turns the needles about it. */
export const SQUARE_PIVOT: [number, number] = [200, 252];
/** Gives the needle angle of the square VU for `db` (VU, 0 = 0 VU). Why: web-router.ts moves the needles with it. */
export const squareAngle = (decibels: number): number => dialAngle(decibels <= -55 ? -60 : decibels);
