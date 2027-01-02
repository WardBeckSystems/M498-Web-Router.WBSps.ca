/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * AMS-81: the fold-down of a receiver to stereo, as four pair modules (1/2 … 7/8): a pan, a fader with the meter of
 * its channel beside it, `CH` ON. The preset keys A–D and Lo/Ro, and the pair keys, are on the module of the receiver.
 *
 * Why a separate file: the AMS-81 modules, their keys and their mix are one job. The router keeps the state of each
 * one (GET / POST /api/ams81) and calls these functions. The shell re-exports ELMA_KNOB (src/modules/elma-knob.ts).
 */

import { SPEAKERS, CHANNEL_COLUMNS } from './kit';
import { setDotName } from '../../src/views/xtm/lib/dot-name';
import type { ApiTarget } from '../../src/app/api-hover';
import { PG_CAP, installPgDefinitions } from '../../src/modules/pg-fader';
import { elmaKnobSvg, installKnobDefs } from '../../src/modules/insert-rack';

/** The fold-down of an AMS-81 as GET /api/ams81 gives it: the gain of each channel into L and into R (decibels, null = off). Why: the mixer shows it. */
export interface AmsMix { 'L': (number | null)[]; 'R': (number | null)[] }
/**
 * The AMS-81 of a receiver: the selection, the presets, the live mix (the selected preset as it plays: the faders
 * change it; a hold on the preset key stores it), the flow and the streams of the presets.
 *
 * Why: the router keeps one for each receiver from GET /api/ams81.
 */
export interface Ams81 { select: string; presets: Record<string, AmsMix>; live?: AmsMix; flow_id: string; streams?: Record<string, string> }
/** Gives what the mixer shows for selection `sel`: the live mix of a preset, or the mix of a pair. Why: renderAms81 and the API (Application Programming Interface) card use it. */
export const amsMix = (unit: Ams81 | undefined, selection: string): AmsMix | undefined =>
  unit ? (AMS_PRESETS.includes(selection) && unit.live && amsSelection(unit.select) === selection ? unit.live : unit.presets[selection]) : undefined;
/** The pair keys of the AMS-81. Why: each pair has its own module and key. */
export const AMS_PAIRS = ['1/2', '3/4', '5/6', '7/8'];
/** The preset keys A–D. Why: the user stores and recalls mixes with them. */
export const AMS_PRESETS = ['A', 'B', 'C', 'D'];
/** Gives the API name of a selection ('Lo/Ro' → 'LoRo'). Why: the Tap names it so. */
export const amsSelection = (value: string) => (value === 'Lo/Ro' ? 'LoRo' : value);

/** The gains of each side of an AMS-81: −15 … +15 decibels or off (FADER_OFF). The mixer shows them as a level and a pan. Why: the faders and the Tap use the same range. */
export const AMS_LOWEST = -15, AMS_HIGHEST = 15, FADER_OFF = -16;
/**
 * Changes a level (decibels, null = off) and a pan (−1 L … +1 R, constant power: the centre is −3 decibels each side) into L / R decibels.
 *
 * Why: the mixer shows level and pan, but the Tap takes L / R gains.
 */
export function panToLR(level: number | null, pan: number): [number | null, number | null] {
  if (level === null) return [null, null];
  const fraction = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  const side = (gain: number) => {
    const decibels = level + 20 * Math.log10(Math.max(gain, 1e-9));
    return decibels < AMS_LOWEST ? null : Math.round(Math.min(AMS_HIGHEST, decibels) * 10) / 10;
  };
  return [side(Math.cos(fraction)), side(Math.sin(fraction))];
}
/** Changes L / R decibels into a level and a pan (the inverse of panToLR). Why: the mixer shows the gains of the Tap as level and pan. */
export function lrToPan(left: number | null, right: number | null): { level: number | null; pan: number } {
  if (left === null && right === null) return { level: null, pan: 0 };
  const linearGain = (decibels: number | null) => (decibels === null ? 0 : Math.pow(10, decibels / 20));
  const leftGain = linearGain(left), rightGain = linearGain(right);
  return { level: Math.round(20 * Math.log10(Math.hypot(leftGain, rightGain)) * 2) / 2, pan: Math.round(((Math.atan2(rightGain, leftGain) * 4) / Math.PI - 1) * 20) / 20 };
}

/**
 * The ends of the slot of the P&G escutcheon, and half the travel inset of the cap (9 pixels at 228 pixels tall).
 *
 * Why: the escutcheon follows WBS (Ward-Beck Systems) drawing B 12001 (P&G fader layout, 1979): a 1.59 × 7.50 in matte black plate, silver
 * lettering both sides of the slot, a countersunk screw top and bottom. It is drawn 159 × 750 (hundredths of an inch)
 * at 1.2 px/mm (48 × 228 pixels), the scale of the Elma knobs. The scale follows this fader: 0 at the top, then the
 * attenuation, unity at 15, and ∞ (off) at the bottom.
 */
const ESCUTCHEON_SLOT_TOP = 120, ESCUTCHEON_SLOT_BOTTOM = 630, ESCUTCHEON_CAP_INSET = 30;
/** Gives the y of `db` on the escutcheon. Why: the scale marks use it. */
const programmeVertical = (decibels: number) =>
  ESCUTCHEON_SLOT_TOP + ESCUTCHEON_CAP_INSET + (1 - (decibels - FADER_OFF) / (AMS_HIGHEST - FADER_OFF)) * (ESCUTCHEON_SLOT_BOTTOM - ESCUTCHEON_SLOT_TOP - 2 * ESCUTCHEON_CAP_INSET);
/** The P&G escutcheon art. Why: the faders of the AMS-81 can show it. */
export const PENNY_AND_GILES_PLATE = (() => {
  const marks: [number, string][] = [[15, '0'], [10, '5'], [5, '10'], [0, '15'], [-5, '20'], [-10, '25'], [FADER_OFF, '∞']];
  const text = marks.map(([decibels, mark]) => {
    const vertical = programmeVertical(decibels) + 10;
    return `<text x="34" y="${vertical}">${mark}</text>`; // one scale, not the same twice (user: "less repeating")
  }).join('');
  return `<svg class="wr-pg-plate" viewBox="0 0 159 750" preserveAspectRatio="none" aria-hidden="true">`
    // No escutcheon plate and no screws (user, 2026-12-03): the fader is directly on the face of the module.
    + `<rect x="74" y="${ESCUTCHEON_SLOT_TOP}" width="11" height="${ESCUTCHEON_SLOT_BOTTOM - ESCUTCHEON_SLOT_TOP}" rx="5.5" fill="#000"/>`
    + `<g fill="#d6d6d6" font-family="Helvetica, Arial, sans-serif" font-size="27" font-weight="600" letter-spacing="1" text-anchor="middle">${text}</g>`
    + `</svg>`;
})();
/**
 * The black ribbed Elma knob of the modules, the knob of the EQs (insert-rack.ts elmaKnobSvg; user, 2026-12-08: "should
 * be the black elma knobs like in the equaliser"; the McCurdy themes draw it as their grey knob, mccurdy-*.css .ir-knob). Its
 * flutes and pointer turn by --rot on the .wr-pan that holds it.
 *
 * Why: the pans of the AMS-81 use it. The shell re-exports it (src/modules/elma-knob.ts).
 */
export const ELMA_KNOB = `<span class="wr-elma ir-knob">${elmaKnobSvg('black')}</span>`;
/** The same knob with its two wings, for a gain (user, 2026-12-14: "to turn something up and down MUST be that style"). */
export const ELMA_GAIN = `<span class="wr-elma ir-knob">${elmaKnobSvg('black', true)}</span>`;
/**
 * The silk screens of PAN (or `BAL`), PUSH and PICK, for the .wr-pan that holds the knob: 0, and from it an arc to each side
 * that grows to its full width. PAN has its 0 over the knob, L and R at its sides. PUSH is the same a quarter turn on:
 * its 0 is at the right, F (front, closer) over the knob and B (back, away) under it, so its knob turns by pushRot.
 * PICK has two arrows from its 0 at the right, one straight up (C, the ceiling) and one straight down (F, the floor; user, 2027-01-02:
 * "these arrows should be straight up and down"); it turns as PUSH.
 *
 * Why: user, 2026-12-16: "the pan knobs should have this above them", "this is what the push silk screen should look
 * like", "for PICK it should be this", "ceiling and floor", with the drawings (their paths and places, without the hole, the line to the next control and the name). In
 * each the knob is at the centre of the 100 × 100 box (web-router.css .wr-panlaw).
 */
export const PAN_LAW = `<svg class="wr-panlaw" viewBox="10 18 100 100" aria-hidden="true"><path d="M52 29C39 30 29 38 24 48H34C38 40 44 33 52 30.5ZM68 29C81 30 91 38 96 48H86C82 40 76 33 68 30.5Z"/><text x="60" y="34">0</text><text x="19" y="74">L</text><text x="101" y="74">R</text></svg>`;
export const PUSH_LAW = `<svg class="wr-panlaw" viewBox="22 10 100 100" aria-hidden="true"><path d="M111 52C110 39 102 29 92 24V34C100 38 107 44 109.5 52ZM111 68C110 81 102 91 92 96V86C100 82 107 76 109.5 68Z"/><text x="108" y="65.5">0</text><text x="72" y="24">F</text><text x="72" y="106">B</text></svg>`;
export const PICK_LAW = `<svg class="wr-panlaw" viewBox="22 10 100 100" aria-hidden="true"><path d="M107 52 106 33 102 33 108 22 114 33 110 33 109 52ZM107 68 106 87 102 87 108 98 114 87 110 87 109 68Z"/><text x="108" y="65.5">0</text><text x="72" y="25">C</text><text x="72" y="105">F</text></svg>`;
/** Gives the knob angle of a PUSH (−1 closer … +1 away) or a PICK (−1 up … +1 down): 0 is at 3 o'clock, as on the silk screen. */
export const pushRot = (value: number) => 90 + value * 135;
if (typeof document !== 'undefined') queueMicrotask(installKnobDefs); // the knobs' gradients, wherever they show
/** Turns the knob −135° … +135° for a pan of −1 … +1. Why: the pan input moves the knob art. */
const elmaSet = (input: HTMLInputElement) => input.closest<HTMLElement>('.wr-pan')?.style.setProperty('--rot', `${+input.value * 135}deg`);

/** Gives a level as the scale reads it: 0 at the top, −15 at unity. Why: the figure agrees with the marks. */
const ofTop = (faderLevel: number) => String(faderLevel - AMS_HIGHEST).replace('-', '−');
/** Gives where the cap is (0 bottom … 1 top) for a fader value. Why: the fader art and the faders of other faces use it. */
export const programmePosition = (value: number) => (value - FADER_OFF) / (AMS_HIGHEST - FADER_OFF);
/** Moves the cap of the fader that holds `t`. Why: the fader input moves the fader art. */
const setProgrammeFader = (fraction: HTMLInputElement) => fraction.closest<HTMLElement>('.wr-pg')?.style.setProperty('--pos', String(programmePosition(+fraction.value)));

/**
 * The scale of the AMS-81 fader. The fader is the P&G fader of the M470F and the knob is the knob of the M462 (user,
 * 2026-12-08: "should be the same faders and knobs as the equaliser M462 and the fader of the M470F"): src/modules/pg-fader.ts,
 * ELMA_KNOB.
 *
 * Why: the scale is the AMS-81's own: 0 at the top, unity at 15 (user, 2026-12-16: "across all things 0 is the top and
 * -15 is unity and the starting point").
 */
const AMS_SCALE = `<span class="pgf-scale" aria-hidden="true">${([[15, '0'], [10, '5'], [5, '10'], [0, '15'], [-5, '20'], [-10, '25'], [FADER_OFF, '∞']] as [number, string][])
  .map(([decibels, fraction]) => `<b style="--at:${programmePosition(decibels).toFixed(3)}"${fraction === '∞' ? ' class="pgf-inf"' : ''}>${fraction}</b>`).join('')}</span>`;
/**
 * Gives the colour of the cap of channel c (from 0): the hand of its pair in the S482's eye, 1/2 red, 3/4 green, 5/6 blue,
 * 7/8 orange (--eye-hand1 … 4, web-router.css), then red again.
 *
 * Why: user, 2026-12-16: "the fader caps should be the same colours as the swim lanes".
 */
const capFill = (column: number) => { const pair = (column >> 1) % 4; return `var(--eye-hand${pair + 1}, ${['#ff3b30', '#2fd158', '#4a9eff', '#ff9f1a'][pair]})`; };
/**
 * Gives one AMS-81 channel strip, made one time (renderAms81 sets its values): the fader with the meter of the channel
 * beside it (the micro POD-22 of the host fills `data-meter-ch`), the pan, `CH` ON and the number.
 *
 * Why: each pair module has two strips.
 */
export const mixStrip = (column: number, meter: boolean) => `<div class="wr-mix-ch wr-mix-none" data-mix-ch="${column + 1}" data-on="">
  <span class="wr-mix-db"></span>
  <div class="wr-mix-fm"><div class="wr-pg pgf" style="--pos:${programmePosition(FADER_OFF)};--cap-fill:${capFill(column)}">${AMS_SCALE}<i class="pgf-slot" aria-hidden="true"></i>${PG_CAP}
    <input type="range" class="pgf-range wr-mix-fader" data-mix="lvl" min="${FADER_OFF}" max="${AMS_HIGHEST}" step="0.5" value="${FADER_OFF}" aria-label="Channel ${column + 1} level" title="Channel ${column + 1} level (bottom = off; Ctrl + click or double-click: −15, unity)" disabled></div>${meter ? `<div class="wr-mix-meter" data-meter-ch="${column}" aria-hidden="true"></div>` : ''}</div>
  <div class="wr-pan" style="--rot:0deg">${PAN_LAW}${ELMA_GAIN}
    <input type="range" class="wr-mix-pan" data-mix="pan" min="-1" max="1" step="0.05" value="0" aria-label="Channel ${column + 1} pan" title="Channel ${column + 1}: where it leaves, left … right (double-click: centre)" disabled></div>
  <button type="button" class="wr-chon" data-mix-on aria-pressed="false" aria-label="Channel ${column + 1} on" title="Channel ${column + 1} on / off" disabled><span>CH ON</span></button>
  <span class="wr-mix-n">${column + 1}</span>
</div>`;

/**
 * Gives the four AMS-81 pair modules of the receiver on Tap slot `slot` (rx1 … rx16), named `name`; `receiveFlow`: the flow
 * whose channels the meters show (the host fills the meter of each channel when `meters`).
 *
 * Why: each receiver has its AMS-81 beside it (user, 2026-12-13: "the receivers should come in and hit an AMS8", "all
 * of them", "then a 2 mix is created of the multichannel"): its 2-mix is the Tap's flow wbs-<slot>-ams81.
 */
export function ams81Modules(slot: string, name: string, receiveFlow: string, meters: boolean): string {
  return `<div class="wr-ams-grid wr-ams-split" data-ams-grid="${slot}">
        <div class="wr-mix"${meters ? ` data-rx-meters="${receiveFlow}"` : ''} aria-label="${name} mix">${AMS_PAIRS.map((value, pair) => `
          <section class="wbs-mod wr-ams-mod" aria-label="${name} AMS-81 ${value}">
            <!-- no white lettering at the foot (user, 2026-12-05: "this should not have the white silk screen") -->
            <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>AMS-81</span></div>
            <!-- pan on top, the fader with its channel's VU bar beside it, CH ON at the foot (user, 2026-12-03) -->
            <div class="wr-ams-strips">${[2 * pair, 2 * pair + 1].map((channel) => mixStrip(channel, !!meters)).join('')}</div>
          </section>`).join('')}</div>
        </div>`;
}

/** What the keys, faders, pans and `CH` ONs of the AMS-81s reach in the router: its state and its calls. Why: ams81.ts does not import web-router.ts. */
export interface Ams81Host {
  ams81(): Record<string, Ams81>;
  ams81Memory(): Record<string, { level: number; pan: number }>;
  /** The stream the receiver of `slot` takes ('' = none). */
  choice(slot: string): string;
  postAms(body: Record<string, unknown>): void;
  renderAms(): void;
  /** Has the receiver of `slot` take `streamId` (a preset brings back its stream). */
  receive(slot: string, streamId: string): void;
}

/** Connects the controls of the AMS-81s in the receivers tab `el`: presets (tap, hold), pairs, faders, pans, `CH` ON. Why: mountReceivers calls it one time. */
export function wireAms81(element: HTMLElement, host: Ams81Host): void {
  installKnobDefs(); installPgDefinitions(); // The gradients of the knobs and the fader caps.
  // AMS-81 presets A-D: a tap recalls the preset (its stored faders, `CH` ONs and pans). A hold on the key stores what
  // plays now into it (the key flashes when it took it).
  const HOLD_MILLISECONDS = 700;
  let holdTimer = 0, held: HTMLElement | null = null;
  element.addEventListener('pointerdown', (domEvent) => {
    const button = (domEvent.target as HTMLElement).closest<HTMLButtonElement>('.wr-ams-preset[data-ams-sel]');
    const row = button?.closest<HTMLElement>('[data-ams]');
    if (!button || !row || button.disabled) return;
    window.clearTimeout(holdTimer);
    held = null;
    holdTimer = window.setTimeout(() => {
      held = button;
      const slot = row.dataset.ams!;
      // The flash: a white ring on its own layer (web-router.css .wr-ams-flash); only its opacity fades (XTM (Ward-Beck XTM console)#74).
      const flash = button.appendChild(document.createElement('i'));
      flash.className = 'wr-ams-flash';
      window.setTimeout(() => flash.remove(), 900);
      host.postAms({ slot, store: button.dataset.amsSel, stream: host.choice(slot) }); // the stream goes with it
    }, HOLD_MILLISECONDS);
  });
  for (const eventName of ['pointerup', 'pointerleave', 'pointercancel']) element.addEventListener(eventName, () => window.clearTimeout(holdTimer));
  element.addEventListener('contextmenu', (domEvent) => { if ((domEvent.target as HTMLElement).closest('.wr-ams-preset')) domEvent.preventDefault(); });
  // AMS-81: a pair, a preset or Lo/Ro. A pair or a preset opens its mixer (a fader and a pan for each channel).
  element.addEventListener('click', (domEvent) => {
    const button = (domEvent.target as HTMLElement).closest<HTMLButtonElement>('[data-ams-sel]');
    const row = button?.closest<HTMLElement>('[data-ams]');
    if (!button || !row || button.disabled) return;
    if (held === button) { held = null; return; } // the hold stored it; the release is not a recall
    const slot = row.dataset.ams!;
    const unit = host.ams81()[slot];
    if (unit) unit.select = button.dataset.amsSel!;
    host.renderAms();
    host.postAms({ slot, select: button.dataset.amsSel });
    // A preset brings back the stream that it was stored on.
    const stream = unit?.streams?.[button.dataset.amsSel!];
    if (stream && stream !== host.choice(slot)) host.receive(slot, stream);
  });
  // Mixer: a fader or a pan moved → the L / R gains of that channel (sent while the hand moves, approximately 15 each second).
  const sendMix = (fraction: HTMLInputElement) => {
    const strip = fraction.closest<HTMLElement>('[data-mix-ch]');
    const grid = fraction.closest<HTMLElement>('[data-ams-grid]');
    if (!strip || !grid) return;
    const slot = grid.dataset.amsGrid!, channel = +strip.dataset.mixCh!;
    const unit = host.ams81()[slot];
    const preset = amsSelection(unit?.select ?? '');
    const mix = amsMix(unit, preset);
    if (!mix) return;
    const faderLevel = +strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!.value;
    const pan = +strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!.value;
    const valueElement = strip.querySelector('.wr-mix-db');
    if (valueElement) valueElement.textContent = faderLevel <= FADER_OFF ? '' : ofTop(faderLevel);
    const memoryKey = `${slot}|${preset}|${channel}`;
    if (strip.dataset.on !== '1') { host.ams81Memory()[memoryKey] = { level: faderLevel, pan }; return; }
    const [left, right] = panToLR(faderLevel <= FADER_OFF ? null : faderLevel, pan);
    for (const [side, decibels] of [['L', left], ['R', right]] as const) {
      if (mix[side][channel - 1] === decibels) continue;
      mix[side][channel - 1] = decibels;
      host.postAms({ slot, preset: unit!.select === 'Lo/Ro' ? 'LoRo' : unit!.select, side, ch: channel, db: decibels });
    }
  };
  let mixTimer = 0;
  element.addEventListener('input', (domEvent) => {
    const fraction = domEvent.target as HTMLInputElement;
    if (!fraction.dataset?.mix) return;
    if (fraction.dataset.mix === 'lvl') setProgrammeFader(fraction); else elmaSet(fraction);
    window.clearTimeout(mixTimer);
    mixTimer = window.setTimeout(() => sendMix(fraction), 60);
  });
  // A double-click centres a pan, and sets a fader to 0 decibels.
  element.addEventListener('dblclick', (domEvent) => {
    const fraction = domEvent.target as HTMLInputElement;
    if (!fraction.dataset?.mix) return;
    fraction.value = '0';
    if (fraction.dataset.mix === 'lvl') setProgrammeFader(fraction); else elmaSet(fraction);
    sendMix(fraction);
  });
  // `CH` ON: the lit lamp passes the channel. Dark mutes it, and keeps the fader and the pan for its return.
  element.addEventListener('click', (domEvent) => {
    const rightGain = (domEvent.target as HTMLElement).closest<HTMLButtonElement>('[data-mix-on]');
    const strip = rightGain?.closest<HTMLElement>('[data-mix-ch]');
    const grid = rightGain?.closest<HTMLElement>('[data-ams-grid]');
    if (!rightGain || !strip || !grid || rightGain.disabled) return;
    const slot = grid.dataset.amsGrid!, channel = +strip.dataset.mixCh!;
    const unit = host.ams81()[slot];
    const preset = amsSelection(unit?.select ?? '');
    const mix = amsMix(unit, preset);
    if (!mix) return;
    const memoryKey = `${slot}|${preset}|${channel}`;
    const fader = strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!;
    const panElement = strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!;
    let left: number | null = null, right: number | null = null;
    if (strip.dataset.on === '1') {
      host.ams81Memory()[memoryKey] = { level: +fader.value, pan: +panElement.value };
    } else {
      // Back where it was. A fader left at the bottom comes back at 0 decibels.
      const faderLevel = +fader.value <= FADER_OFF ? 0 : +fader.value;
      fader.value = String(faderLevel);
      setProgrammeFader(fader);
      [left, right] = panToLR(faderLevel, +panElement.value);
      delete host.ams81Memory()[memoryKey];
    }
    const on = left !== null || right !== null;
    strip.dataset.on = on ? '1' : '';
    rightGain.classList.toggle('lit', on);
    rightGain.setAttribute('aria-pressed', String(on));
    for (const [side, decibels] of [['L', left], ['R', right]] as const) {
      if (mix[side][channel - 1] === decibels) continue;
      mix[side][channel - 1] = decibels;
      host.postAms({ slot, preset: unit!.select === 'Lo/Ro' ? 'LoRo' : unit!.select, side, ch: channel, db: decibels });
    }
  });
}

/**
 * Draws the AMS-81 rows: the lit selection, the pairs past the channels of the stream dark, the mix of the preset.
 *
 * Why: the router calls it after each change of the AMS-81 state.
 */
export function renderAms81(
  receiveElement: HTMLElement | null,
  ams81: Record<string, Ams81>,
  status: (slot: string) => { active: boolean; channels?: number; labels?: string[] } | undefined,
  ams81Memory: Record<string, { level: number; pan: number }>,
): void {
  for (const grid of receiveElement?.querySelectorAll<HTMLElement>('[data-ams-grid]') ?? []) {
    const slot = grid.dataset.amsGrid!;
    const row = receiveElement!.querySelector<HTMLElement>(`[data-ams="${slot}"]`);
    if (!row) continue;
    const unit = ams81[slot];
    const selection = amsSelection(unit?.select ?? '');
    const st = status(slot);
    const channelNumbers = st?.active && st.channels ? st.channels : 8;
    // The name of each channel on its screen (user, 2026-12-04: "red dot matrix channel name … changes as needed"): the
    // labels of the stream when the Tap has them, else the speakers of a 5.1 / 7.1, else `CH` n.
    grid.querySelectorAll<HTMLElement>('[data-mix-ch]').forEach((strip) => {
      const column = +strip.dataset.mixCh! - 1;
      // The second of a pair is at the right of its screen (user, 2026-12-05: "the channel two should be right justified").
      setDotName(strip.querySelector('.wr-mix-n'), (column < channelNumbers && (st?.labels?.[column] || SPEAKERS[channelNumbers]?.[column])) || `CH ${column + 1}`, CHANNEL_COLUMNS, 'yellow', 1, column % 2 ? 'right' : 'left');
    });
    row.querySelectorAll<HTMLButtonElement>('[data-ams-sel]').forEach((rightGain) => {
      const value = rightGain.dataset.amsSel!;
      const pair = AMS_PAIRS.indexOf(value);
      rightGain.disabled = !unit || (pair >= 0 && 2 * pair + 1 > channelNumbers);
      rightGain.classList.toggle('active', value === selection);
      rightGain.setAttribute('aria-pressed', String(value === selection));
    });
    // The eight strips stay (their meters run). The two channels of a pair, or the eight of a preset, take the hand;
    // the others are dark. Lo/Ro is a fixed fold: each fader is dark.
    const mix = amsMix(unit, selection);
    const mixElement = grid.querySelector<HTMLElement>('.wr-mix');
    if (!mixElement || mixElement.contains(document.activeElement)) continue;
    const pair = AMS_PAIRS.indexOf(selection);
    const channelIndices = !mix ? [] : pair >= 0 ? [2 * pair, 2 * pair + 1] : Array.from({ length: 8 }, (_, column) => column);
    const key = JSON.stringify([selection, mix ?? null, channelNumbers, channelIndices.map((column) => ams81Memory[`${slot}|${selection}|${column + 1}`] ?? null)]);
    if (grid.dataset.key === key) continue;
    grid.dataset.key = key;
    mixElement.setAttribute('aria-label', `${selection} mix`);
    mixElement.querySelectorAll<HTMLElement>('[data-mix-ch]').forEach((strip) => {
      const column = +strip.dataset.mixCh! - 1;
      const live = channelIndices.includes(column) && column < channelNumbers;
      const got = mix ? lrToPan(mix.L[column], mix.R[column]) : { level: null, pan: 0 };
      const on = got.level !== null;
      // A dark channel shows where its fader was left (`CH` ON brings it back there)
      const memory = on ? null : ams81Memory[`${slot}|${selection}|${column + 1}`];
      const level = on ? got.level : memory && memory.level > FADER_OFF ? memory.level : null;
      const pan = on ? got.pan : memory ? memory.pan : got.pan;
      const faderLevel = level === null ? FADER_OFF : Math.max(AMS_LOWEST, Math.min(AMS_HIGHEST, level));
      strip.classList.toggle('wr-mix-none', !live);
      strip.dataset.on = on ? '1' : '';
      strip.querySelector('.wr-mix-db')!.textContent = level === null || !live ? '' : ofTop(faderLevel);
      const fader = strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!;
      const panElement = strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!;
      const chon = strip.querySelector<HTMLButtonElement>('[data-mix-on]')!;
      fader.value = String(faderLevel);
      panElement.value = String(pan);
      setProgrammeFader(fader);
      elmaSet(panElement);
      fader.disabled = panElement.disabled = chon.disabled = !live;
      chon.classList.toggle('lit', on && live);
      chon.setAttribute('aria-pressed', String(on && live));
    });
  }
}

/** Gives the API card for an AMS-81 key, fader, pan or `CH` ON of the receiver on `slot`, named `name` (`a`: its fold-down). Why: the API hover. */
export function amsApiOf(control: HTMLElement, slot: string, name: string, unit: Ams81 | undefined): ApiTarget | null {
  const module = 'AMS-81 Fold-down';
  const does = `${name}: the received channels folded to stereo (MXL flow ${unit?.flow_id ?? `wbs-${slot}-ams81`})`;
  if (control.matches('button[data-ams-sel]')) {
    const value = control.dataset.amsSel!;
    return {
      module, does, control: value === 'LoRo' ? 'Lo/Ro' : AMS_PRESETS.includes(value) ? `PRESET ${value}` : `PAIR ${value}`, value: unit ? (amsSelection(unit.select) === value ? 'selected' : 'off') : '—',
      range: AMS_PRESETS.includes(value) ? `tap: select; hold: {slot, store: "${value}", stream} stores what plays` : '1/2 | 3/4 | 5/6 | 7/8 | A–D | LoRo',
      method: 'POST', path: '/api/ams81', body: { slot, select: value }, read: `/api/ams81 → ${slot}.select`,
    };
  }
  const kind = control.matches('input[data-mix="lvl"]') ? 'lvl' : control.matches('input[data-mix="pan"]') ? 'pan' : control.matches('button[data-mix-on]') ? 'on' : '';
  const strip = control.closest<HTMLElement>('[data-mix-ch]');
  if (!kind || !strip || !unit) return null;
  const channel = +strip.dataset.mixCh!;
  const selection = amsSelection(unit.select);
  const preset = unit.select === 'Lo/Ro' ? 'LoRo' : unit.select;
  const faderLevel = +strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!.value;
  const pan = +strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!.value;
  const on = strip.dataset.on === '1';
  // What the hand sends: the fader and the pan as they are; `CH` ON the opposite.
  const [left, right] = kind === 'on'
    ? (on ? [null, null] : panToLR(faderLevel <= FADER_OFF ? 0 : faderLevel, pan))
    : panToLR(faderLevel <= FADER_OFF ? null : faderLevel, pan);
  const fmt = (value: number | null) => (value === null ? 'off' : `${value > 0 ? '+' : ''}${value} dB`);
  const value = kind === 'lvl' ? (faderLevel <= FADER_OFF ? 'off' : fmt(faderLevel)) : kind === 'pan' ? (pan === 0 ? 'centre' : `${pan < 0 ? 'L' : 'R'} ${Math.abs(pan)}`) : on ? 'on' : 'off';
  const field = AMS_PRESETS.includes(selection) ? 'live' : `presets["${selection}"]`;
  return {
    module, does, control: `CH ${channel} ${kind === 'lvl' ? 'LEVEL' : kind === 'pan' ? 'PAN' : 'ON'}`, value,
    range: `db −15 … +15 or null (off), one POST a side: L ${fmt(left)}, R ${fmt(right)}${!on && kind !== 'on' ? '; CH off: kept in the page until CH ON' : ''}`,
    method: 'POST', path: '/api/ams81', body: { slot, preset, side: 'L', ch: channel, db: left },
    read: `/api/ams81 → ${slot}.${field}.L[${channel - 1}]`,
  };
}
