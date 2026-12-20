/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * AMS-81: the fold-down of a receiver to stereo, as four pair modules (1/2 … 7/8): a pan, a fader with the meter of
 * its channel beside it, CH ON. The preset keys A–D and Lo/Ro, and the pair keys, are on the module of the receiver.
 *
 * Why a separate file: the AMS-81 modules, their keys and their mix are one job. The router keeps the state of each
 * one (GET / POST /api/ams81) and calls these functions. The shell re-exports ELMA_KNOB (src/modules/elma-knob.ts).
 */

import { SPEAKERS, CHANNEL_COLUMNS } from './kit';
import { setDotName } from '../../src/views/xtm/lib/dot-name';
import type { ApiTarget } from '../../src/app/api-hover';
import { PG_CAP, installPgDefs } from '../../src/modules/pg-fader';
import { elmaKnobSvg, installKnobDefs } from '../../src/modules/insert-rack';

/** The fold-down of an AMS-81 as GET /api/ams81 gives it: the gain of each channel into L and into R (dB, null = off). Why: the mixer shows it. */
export interface AmsMix { L: (number | null)[]; R: (number | null)[] }
/**
 * The AMS-81 of a receiver: the selection, the presets, the live mix (the selected preset as it plays: the faders
 * change it; a hold on the preset key stores it), the flow and the streams of the presets.
 *
 * Why: the router keeps one for each receiver from GET /api/ams81.
 */
export interface Ams81 { select: string; presets: Record<string, AmsMix>; live?: AmsMix; flow_id: string; streams?: Record<string, string> }
/** Gives what the mixer shows for selection `sel`: the live mix of a preset, or the mix of a pair. Why: renderAms81 and the API card use it. */
export const amsMix = (a: Ams81 | undefined, sel: string): AmsMix | undefined =>
  a ? (AMS_PRESETS.includes(sel) && a.live && amsSel(a.select) === sel ? a.live : a.presets[sel]) : undefined;
/** The pair keys of the AMS-81. Why: each pair has its own module and key. */
export const AMS_PAIRS = ['1/2', '3/4', '5/6', '7/8'];
/** The preset keys A–D. Why: the user stores and recalls mixes with them. */
export const AMS_PRESETS = ['A', 'B', 'C', 'D'];
/** Gives the API name of a selection ('Lo/Ro' → 'LoRo'). Why: the Tap names it so. */
export const amsSel = (v: string) => (v === 'Lo/Ro' ? 'LoRo' : v);

/** The gains of each side of an AMS-81: −15 … +15 dB or off (FADER_OFF). The mixer shows them as a level and a pan. Why: the faders and the Tap use the same range. */
export const AMS_MIN = -15, AMS_MAX = 15, FADER_OFF = -16;
/**
 * Changes a level (dB, null = off) and a pan (−1 L … +1 R, constant power: the centre is −3 dB each side) into L / R dB.
 *
 * Why: the mixer shows level and pan, but the Tap takes L / R gains.
 */
export function panToLR(level: number | null, pan: number): [number | null, number | null] {
  if (level === null) return [null, null];
  const t = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  const side = (g: number) => {
    const db = level + 20 * Math.log10(Math.max(g, 1e-9));
    return db < AMS_MIN ? null : Math.round(Math.min(AMS_MAX, db) * 10) / 10;
  };
  return [side(Math.cos(t)), side(Math.sin(t))];
}
/** Changes L / R dB into a level and a pan (the inverse of panToLR). Why: the mixer shows the gains of the Tap as level and pan. */
export function lrToPan(l: number | null, r: number | null): { level: number | null; pan: number } {
  if (l === null && r === null) return { level: null, pan: 0 };
  const lin = (d: number | null) => (d === null ? 0 : Math.pow(10, d / 20));
  const a = lin(l), b = lin(r);
  return { level: Math.round(20 * Math.log10(Math.hypot(a, b)) * 2) / 2, pan: Math.round(((Math.atan2(b, a) * 4) / Math.PI - 1) * 20) / 20 };
}

/**
 * The ends of the slot of the P&G escutcheon, and half the travel inset of the cap (9 px at 228 px tall).
 *
 * Why: the escutcheon follows WBS drawing B 12001 (P&G fader layout, 1979): a 1.59 × 7.50 in matte black plate, silver
 * lettering both sides of the slot, a countersunk screw top and bottom. It is drawn 159 × 750 (hundredths of an inch)
 * at 1.2 px/mm (48 × 228 px), the scale of the Elma knobs. The scale follows this fader: 0 at the top, then the
 * attenuation, unity at 15, and ∞ (off) at the bottom.
 */
const PG_TOP = 120, PG_BOT = 630, PG_THUMB = 30;
/** Gives the y of `db` on the escutcheon. Why: the scale marks use it. */
const pgY = (db: number) =>
  PG_TOP + PG_THUMB + (1 - (db - FADER_OFF) / (AMS_MAX - FADER_OFF)) * (PG_BOT - PG_TOP - 2 * PG_THUMB);
/** The P&G escutcheon art. Why: the faders of the AMS-81 can show it. */
export const PG_PLATE = (() => {
  const marks: [number, string][] = [[15, '0'], [10, '5'], [5, '10'], [0, '15'], [-5, '20'], [-10, '25'], [FADER_OFF, '∞']];
  const text = marks.map(([db, t]) => {
    const y = pgY(db) + 10;
    return `<text x="34" y="${y}">${t}</text>`; // one scale, not the same twice (user: "less repeating")
  }).join('');
  return `<svg class="wr-pg-plate" viewBox="0 0 159 750" preserveAspectRatio="none" aria-hidden="true">`
    // No escutcheon plate and no screws (user, 2026-12-03): the fader is directly on the face of the module.
    + `<rect x="74" y="${PG_TOP}" width="11" height="${PG_BOT - PG_TOP}" rx="5.5" fill="#000"/>`
    + `<g fill="#d6d6d6" font-family="Helvetica, Arial, sans-serif" font-size="27" font-weight="600" letter-spacing="1" text-anchor="middle">${text}</g>`
    + `</svg>`;
})();
/**
 * The black ribbed Elma knob of the modules, the knob of the EQs (insert-rack.ts elmaKnobSvg; user, 2026-12-08: "should
 * be the black elma knobs like in the eq"; the McCurdy themes draw it as their grey knob, mccurdy-*.css .ir-knob). Its
 * flutes and pointer turn by --rot on the .wr-pan that holds it.
 *
 * Why: the pans of the AMS-81 use it. The shell re-exports it (src/modules/elma-knob.ts).
 */
export const ELMA_KNOB = `<span class="wr-elma ir-knob">${elmaKnobSvg('black')}</span>`;
/** The same knob with its two wings, for a gain (user, 2026-12-14: "to turn something up and down MUST be that style"). */
export const ELMA_GAIN = `<span class="wr-elma ir-knob">${elmaKnobSvg('black', true)}</span>`;
/**
 * The silk screens of PAN (or BAL), PUSH and PICK, for the .wr-pan that holds the knob: 0, and from it an arc to each side
 * that grows to its full width. PAN has its 0 over the knob, L and R at its sides. PUSH is the same a quarter turn on:
 * its 0 is at the right, F (front, closer) over the knob and B (back, away) under it, so its knob turns by pushRot.
 * PICK has straight arrows from its 0 at the right, up to C under the line of the ceiling and down to F over the line of the floor; it turns as PUSH.
 *
 * Why: user, 2026-12-16: "the pan knobs should have this above them", "this is what the push silk screen should look
 * like", "for PICK it should be this", "ceiling and floor", with the drawings (their paths and places, without the hole, the line to the next control and the name). In
 * each the knob is at the centre of the 100 × 100 box (web-router.css .wr-panlaw).
 */
export const PAN_LAW = `<svg class="wr-panlaw" viewBox="10 18 100 100" aria-hidden="true"><path d="M52 29C39 30 29 38 24 48H34C38 40 44 33 52 30.5ZM68 29C81 30 91 38 96 48H86C82 40 76 33 68 30.5Z"/><text x="60" y="34">0</text><text x="19" y="74">L</text><text x="101" y="74">R</text></svg>`;
export const PUSH_LAW = `<svg class="wr-panlaw" viewBox="22 10 100 100" aria-hidden="true"><path d="M111 52C110 39 102 29 92 24V34C100 38 107 44 109.5 52ZM111 68C110 81 102 91 92 96V86C100 82 107 76 109.5 68Z"/><text x="108" y="65.5">0</text><text x="72" y="24">F</text><text x="72" y="106">B</text></svg>`;
export const PICK_LAW = `<svg class="wr-panlaw" viewBox="22 10 100 100" aria-hidden="true"><path d="M111 52 108.5 52 95.5 31 92 34 90 23 101 25 97.5 29ZM111 68 108.5 68 95.5 89 92 86 90 97 101 95 97.5 91ZM60 9.25H124V10.75H60ZM60 109.25H124V110.75H60Z"/><text x="108" y="65.5">0</text><text x="72" y="25">C</text><text x="72" y="105">F</text></svg>`;
/** Gives the knob angle of a PUSH (−1 closer … +1 away) or a PICK (−1 up … +1 down): 0 is at 3 o'clock, as on the silk screen. */
export const pushRot = (v: number) => 90 + v * 135;
if (typeof document !== 'undefined') queueMicrotask(installKnobDefs); // the knobs' gradients, wherever they show
/** Turns the knob −135° … +135° for a pan of −1 … +1. Why: the pan input moves the knob art. */
const elmaSet = (t: HTMLInputElement) => t.closest<HTMLElement>('.wr-pan')?.style.setProperty('--rot', `${+t.value * 135}deg`);

/** Gives a level as the scale reads it: 0 at the top, −15 at unity. Why: the figure agrees with the marks. */
const ofTop = (lvl: number) => String(lvl - AMS_MAX).replace('-', '−');
/** Gives where the cap is (0 bottom … 1 top) for a fader value. Why: the fader art and the faders of other faces use it. */
export const pgPos = (v: number) => (v - FADER_OFF) / (AMS_MAX - FADER_OFF);
/** Moves the cap of the fader that holds `t`. Why: the fader input moves the fader art. */
const pgSet = (t: HTMLInputElement) => t.closest<HTMLElement>('.wr-pg')?.style.setProperty('--pos', String(pgPos(+t.value)));

/**
 * The scale of the AMS-81 fader. The fader is the P&G fader of the M470F and the knob is the knob of the M462 (user,
 * 2026-12-08: "should be the same faders and knobs as the eq M462 and the fader of the M470F"): src/modules/pg-fader.ts,
 * ELMA_KNOB.
 *
 * Why: the scale is the AMS-81's own: 0 at the top, unity at 15 (user, 2026-12-16: "across all things 0 is the top and
 * -15 is unity and the starting point").
 */
const AMS_SCALE = `<span class="pgf-scale" aria-hidden="true">${([[15, '0'], [10, '5'], [5, '10'], [0, '15'], [-5, '20'], [-10, '25'], [FADER_OFF, '∞']] as [number, string][])
  .map(([db, t]) => `<b style="--at:${pgPos(db).toFixed(3)}"${t === '∞' ? ' class="pgf-inf"' : ''}>${t}</b>`).join('')}</span>`;
/**
 * Gives the colour of the cap of channel c (from 0): the hand of its pair in the S482's eye, 1/2 red, 3/4 green, 5/6 blue,
 * 7/8 orange (--eye-hand1 … 4, web-router.css), then red again.
 *
 * Why: user, 2026-12-16: "the fader caps should be the same colours as the swim lanes".
 */
const capFill = (c: number) => { const p = (c >> 1) % 4; return `var(--eye-hand${p + 1}, ${['#ff3b30', '#2fd158', '#4a9eff', '#ff9f1a'][p]})`; };
/**
 * Gives one AMS-81 channel strip, made one time (renderAms81 sets its values): the fader with the meter of the channel
 * beside it (the micro POD-22 of the host fills `data-meter-ch`), the pan, CH ON and the number.
 *
 * Why: each pair module has two strips.
 */
export const mixStrip = (c: number, meter: boolean) => `<div class="wr-mix-ch wr-mix-none" data-mix-ch="${c + 1}" data-on="">
  <span class="wr-mix-db"></span>
  <div class="wr-mix-fm"><div class="wr-pg pgf" style="--pos:${pgPos(FADER_OFF)};--cap-fill:${capFill(c)}">${AMS_SCALE}<i class="pgf-slot" aria-hidden="true"></i>${PG_CAP}
    <input type="range" class="pgf-range wr-mix-fader" data-mix="lvl" min="${FADER_OFF}" max="${AMS_MAX}" step="0.5" value="${FADER_OFF}" aria-label="Channel ${c + 1} level" title="Channel ${c + 1} level (bottom = off; Ctrl + click or double-click: −15, unity)" disabled></div>${meter ? `<div class="wr-mix-meter" data-meter-ch="${c}" aria-hidden="true"></div>` : ''}</div>
  <div class="wr-pan" style="--rot:0deg">${PAN_LAW}${ELMA_GAIN}
    <input type="range" class="wr-mix-pan" data-mix="pan" min="-1" max="1" step="0.05" value="0" aria-label="Channel ${c + 1} pan" title="Channel ${c + 1}: where it leaves, left … right (double-click: centre)" disabled></div>
  <button type="button" class="wr-chon" data-mix-on aria-pressed="false" aria-label="Channel ${c + 1} on" title="Channel ${c + 1} on / off" disabled><span>CH ON</span></button>
  <span class="wr-mix-n">${c + 1}</span>
</div>`;

/**
 * Gives the four AMS-81 pair modules of the receiver on Tap slot `slot` (rx1 … rx16), named `name`; `rxFlow`: the flow
 * whose channels the meters show (the host fills the meter of each channel when `meters`).
 *
 * Why: each receiver has its AMS-81 beside it (user, 2026-12-13: "the receivers should come in and hit an AMS8", "all
 * of them", "then a 2 mix is created of the multichannel"): its 2-mix is the Tap's flow wbs-<slot>-ams81.
 */
export function ams81Modules(slot: string, name: string, rxFlow: string, meters: boolean): string {
  return `<div class="wr-ams-grid wr-ams-split" data-ams-grid="${slot}">
        <div class="wr-mix"${meters ? ` data-rx-meters="${rxFlow}"` : ''} aria-label="${name} mix">${AMS_PAIRS.map((v, p) => `
          <section class="wbs-mod wr-ams-mod" aria-label="${name} AMS-81 ${v}">
            <!-- no white lettering at the foot (user, 2026-12-05: "this should not have the white silk screen") -->
            <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>AMS-81</span></div>
            <!-- pan on top, the fader with its channel's VU bar beside it, CH ON at the foot (user, 2026-12-03) -->
            <div class="wr-ams-strips">${[2 * p, 2 * p + 1].map((ch) => mixStrip(ch, !!meters)).join('')}</div>
          </section>`).join('')}</div>
        </div>`;
}

/** What the keys, faders, pans and CH ONs of the AMS-81s reach in the router: its state and its calls. Why: ams81.ts does not import web-router.ts. */
export interface Ams81Host {
  ams81(): Record<string, Ams81>;
  amsMem(): Record<string, { level: number; pan: number }>;
  /** The stream the receiver of `slot` takes ('' = none). */
  choice(slot: string): string;
  postAms(body: Record<string, unknown>): void;
  renderAms(): void;
  /** Has the receiver of `slot` take `streamId` (a preset brings back its stream). */
  receive(slot: string, streamId: string): void;
}

/** Connects the controls of the AMS-81s in the receivers tab `el`: presets (tap, hold), pairs, faders, pans, CH ON. Why: mountReceivers calls it one time. */
export function wireAms81(el: HTMLElement, host: Ams81Host): void {
  installKnobDefs(); installPgDefs(); // The gradients of the knobs and the fader caps.
  // AMS-81 presets A-D: a tap recalls the preset (its stored faders, CH ONs and pans). A hold on the key stores what
  // plays now into it (the key flashes when it took it).
  const HOLD_MS = 700;
  let holdT = 0, held: HTMLElement | null = null;
  el.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.wr-ams-preset[data-ams-sel]');
    const row = b?.closest<HTMLElement>('[data-ams]');
    if (!b || !row || b.disabled) return;
    window.clearTimeout(holdT);
    held = null;
    holdT = window.setTimeout(() => {
      held = b;
      const slot = row.dataset.ams!;
      // The flash: a white ring on its own layer (web-router.css .wr-ams-flash); only its opacity fades (XTM#74).
      const flash = b.appendChild(document.createElement('i'));
      flash.className = 'wr-ams-flash';
      window.setTimeout(() => flash.remove(), 900);
      host.postAms({ slot, store: b.dataset.amsSel, stream: host.choice(slot) }); // the stream goes with it
    }, HOLD_MS);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => window.clearTimeout(holdT));
  el.addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).closest('.wr-ams-preset')) e.preventDefault(); });
  // AMS-81: a pair, a preset or Lo/Ro. A pair or a preset opens its mixer (a fader and a pan for each channel).
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ams-sel]');
    const row = b?.closest<HTMLElement>('[data-ams]');
    if (!b || !row || b.disabled) return;
    if (held === b) { held = null; return; } // the hold stored it; the release is not a recall
    const slot = row.dataset.ams!;
    const a = host.ams81()[slot];
    if (a) a.select = b.dataset.amsSel!;
    host.renderAms();
    host.postAms({ slot, select: b.dataset.amsSel });
    // A preset brings back the stream that it was stored on.
    const stream = a?.streams?.[b.dataset.amsSel!];
    if (stream && stream !== host.choice(slot)) host.receive(slot, stream);
  });
  // Mixer: a fader or a pan moved → the L / R gains of that channel (sent while the hand moves, approx. 15 each second).
  const sendMix = (t: HTMLInputElement) => {
    const strip = t.closest<HTMLElement>('[data-mix-ch]');
    const grid = t.closest<HTMLElement>('[data-ams-grid]');
    if (!strip || !grid) return;
    const slot = grid.dataset.amsGrid!, ch = +strip.dataset.mixCh!;
    const a = host.ams81()[slot];
    const preset = amsSel(a?.select ?? '');
    const mix = amsMix(a, preset);
    if (!mix) return;
    const lvl = +strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!.value;
    const pan = +strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!.value;
    const val = strip.querySelector('.wr-mix-db');
    if (val) val.textContent = lvl <= FADER_OFF ? '' : ofTop(lvl);
    const memKey = `${slot}|${preset}|${ch}`;
    if (strip.dataset.on !== '1') { host.amsMem()[memKey] = { level: lvl, pan }; return; }
    const [l, r] = panToLR(lvl <= FADER_OFF ? null : lvl, pan);
    for (const [side, db] of [['L', l], ['R', r]] as const) {
      if (mix[side][ch - 1] === db) continue;
      mix[side][ch - 1] = db;
      host.postAms({ slot, preset: a!.select === 'Lo/Ro' ? 'LoRo' : a!.select, side, ch, db });
    }
  };
  let mixTimer = 0;
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.mix) return;
    if (t.dataset.mix === 'lvl') pgSet(t); else elmaSet(t);
    window.clearTimeout(mixTimer);
    mixTimer = window.setTimeout(() => sendMix(t), 60);
  });
  // A double-click centres a pan, and sets a fader to 0 dB.
  el.addEventListener('dblclick', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.dataset?.mix) return;
    t.value = '0';
    if (t.dataset.mix === 'lvl') pgSet(t); else elmaSet(t);
    sendMix(t);
  });
  // CH ON: the lit lamp passes the channel. Dark mutes it, and keeps the fader and the pan for its return.
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mix-on]');
    const strip = b?.closest<HTMLElement>('[data-mix-ch]');
    const grid = b?.closest<HTMLElement>('[data-ams-grid]');
    if (!b || !strip || !grid || b.disabled) return;
    const slot = grid.dataset.amsGrid!, ch = +strip.dataset.mixCh!;
    const a = host.ams81()[slot];
    const preset = amsSel(a?.select ?? '');
    const mix = amsMix(a, preset);
    if (!mix) return;
    const memKey = `${slot}|${preset}|${ch}`;
    const fader = strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!;
    const panEl = strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!;
    let l: number | null = null, r: number | null = null;
    if (strip.dataset.on === '1') {
      host.amsMem()[memKey] = { level: +fader.value, pan: +panEl.value };
    } else {
      // Back where it was. A fader left at the bottom comes back at 0 dB.
      const lvl = +fader.value <= FADER_OFF ? 0 : +fader.value;
      fader.value = String(lvl);
      pgSet(fader);
      [l, r] = panToLR(lvl, +panEl.value);
      delete host.amsMem()[memKey];
    }
    const on = l !== null || r !== null;
    strip.dataset.on = on ? '1' : '';
    b.classList.toggle('lit', on);
    b.setAttribute('aria-pressed', String(on));
    for (const [side, db] of [['L', l], ['R', r]] as const) {
      if (mix[side][ch - 1] === db) continue;
      mix[side][ch - 1] = db;
      host.postAms({ slot, preset: a!.select === 'Lo/Ro' ? 'LoRo' : a!.select, side, ch, db });
    }
  });
}

/**
 * Draws the AMS-81 rows: the lit selection, the pairs past the channels of the stream dark, the mix of the preset.
 *
 * Why: the router calls it after each change of the AMS-81 state.
 */
export function renderAms81(
  rxEl: HTMLElement | null,
  ams81: Record<string, Ams81>,
  status: (slot: string) => { active: boolean; channels?: number; labels?: string[] } | undefined,
  amsMem: Record<string, { level: number; pan: number }>,
): void {
  for (const grid of rxEl?.querySelectorAll<HTMLElement>('[data-ams-grid]') ?? []) {
    const slot = grid.dataset.amsGrid!;
    const row = rxEl!.querySelector<HTMLElement>(`[data-ams="${slot}"]`);
    if (!row) continue;
    const a = ams81[slot];
    const sel = amsSel(a?.select ?? '');
    const st = status(slot);
    const chs = st?.active && st.channels ? st.channels : 8;
    // The name of each channel on its screen (user, 2026-12-04: "red dot matrix channel name … changes as needed"): the
    // labels of the stream when the Tap has them, else the speakers of a 5.1 / 7.1, else CH n.
    grid.querySelectorAll<HTMLElement>('[data-mix-ch]').forEach((strip) => {
      const c = +strip.dataset.mixCh! - 1;
      // The second of a pair is at the right of its screen (user, 2026-12-05: "the ch two should be right justified").
      setDotName(strip.querySelector('.wr-mix-n'), (c < chs && (st?.labels?.[c] || SPEAKERS[chs]?.[c])) || `CH ${c + 1}`, CHANNEL_COLUMNS, 'yellow', 1, c % 2 ? 'right' : 'left');
    });
    row.querySelectorAll<HTMLButtonElement>('[data-ams-sel]').forEach((b) => {
      const v = b.dataset.amsSel!;
      const pair = AMS_PAIRS.indexOf(v);
      b.disabled = !a || (pair >= 0 && 2 * pair + 1 > chs);
      b.classList.toggle('active', v === sel);
      b.setAttribute('aria-pressed', String(v === sel));
    });
    // The eight strips stay (their meters run). The two channels of a pair, or the eight of a preset, take the hand;
    // the others are dark. Lo/Ro is a fixed fold: each fader is dark.
    const mix = amsMix(a, sel);
    const mixEl = grid.querySelector<HTMLElement>('.wr-mix');
    if (!mixEl || mixEl.contains(document.activeElement)) continue;
    const pair = AMS_PAIRS.indexOf(sel);
    const chans = !mix ? [] : pair >= 0 ? [2 * pair, 2 * pair + 1] : Array.from({ length: 8 }, (_, c) => c);
    const key = JSON.stringify([sel, mix ?? null, chs, chans.map((c) => amsMem[`${slot}|${sel}|${c + 1}`] ?? null)]);
    if (grid.dataset.key === key) continue;
    grid.dataset.key = key;
    mixEl.setAttribute('aria-label', `${sel} mix`);
    mixEl.querySelectorAll<HTMLElement>('[data-mix-ch]').forEach((strip) => {
      const c = +strip.dataset.mixCh! - 1;
      const live = chans.includes(c) && c < chs;
      const got = mix ? lrToPan(mix.L[c], mix.R[c]) : { level: null, pan: 0 };
      const on = got.level !== null;
      // A dark channel shows where its fader was left (CH ON brings it back there)
      const mem = on ? null : amsMem[`${slot}|${sel}|${c + 1}`];
      const level = on ? got.level : mem && mem.level > FADER_OFF ? mem.level : null;
      const pan = on ? got.pan : mem ? mem.pan : got.pan;
      const lvl = level === null ? FADER_OFF : Math.max(AMS_MIN, Math.min(AMS_MAX, level));
      strip.classList.toggle('wr-mix-none', !live);
      strip.dataset.on = on ? '1' : '';
      strip.querySelector('.wr-mix-db')!.textContent = level === null || !live ? '' : ofTop(lvl);
      const fader = strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!;
      const panEl = strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!;
      const chon = strip.querySelector<HTMLButtonElement>('[data-mix-on]')!;
      fader.value = String(lvl);
      panEl.value = String(pan);
      pgSet(fader);
      elmaSet(panEl);
      fader.disabled = panEl.disabled = chon.disabled = !live;
      chon.classList.toggle('lit', on && live);
      chon.setAttribute('aria-pressed', String(on && live));
    });
  }
}

/** Gives the API card for an AMS-81 key, fader, pan or CH ON of the receiver on `slot`, named `name` (`a`: its fold-down). Why: the API hover. */
export function amsApiOf(h: HTMLElement, slot: string, name: string, a: Ams81 | undefined): ApiTarget | null {
  const module = 'AMS-81 Fold-down';
  const does = `${name}: the received channels folded to stereo (MXL flow ${a?.flow_id ?? `wbs-${slot}-ams81`})`;
  if (h.matches('button[data-ams-sel]')) {
    const v = h.dataset.amsSel!;
    return {
      module, does, control: v === 'LoRo' ? 'Lo/Ro' : AMS_PRESETS.includes(v) ? `PRESET ${v}` : `PAIR ${v}`, value: a ? (amsSel(a.select) === v ? 'selected' : 'off') : '—',
      range: AMS_PRESETS.includes(v) ? `tap: select; hold: {slot, store: "${v}", stream} stores what plays` : '1/2 | 3/4 | 5/6 | 7/8 | A–D | LoRo',
      method: 'POST', path: '/api/ams81', body: { slot, select: v }, read: `/api/ams81 → ${slot}.select`,
    };
  }
  const kind = h.matches('input[data-mix="lvl"]') ? 'lvl' : h.matches('input[data-mix="pan"]') ? 'pan' : h.matches('button[data-mix-on]') ? 'on' : '';
  const strip = h.closest<HTMLElement>('[data-mix-ch]');
  if (!kind || !strip || !a) return null;
  const ch = +strip.dataset.mixCh!;
  const sel = amsSel(a.select);
  const preset = a.select === 'Lo/Ro' ? 'LoRo' : a.select;
  const lvl = +strip.querySelector<HTMLInputElement>('[data-mix="lvl"]')!.value;
  const pan = +strip.querySelector<HTMLInputElement>('[data-mix="pan"]')!.value;
  const on = strip.dataset.on === '1';
  // What the hand sends: the fader and the pan as they are; CH ON the opposite.
  const [l, r] = kind === 'on'
    ? (on ? [null, null] : panToLR(lvl <= FADER_OFF ? 0 : lvl, pan))
    : panToLR(lvl <= FADER_OFF ? null : lvl, pan);
  const fmt = (v: number | null) => (v === null ? 'off' : `${v > 0 ? '+' : ''}${v} dB`);
  const value = kind === 'lvl' ? (lvl <= FADER_OFF ? 'off' : fmt(lvl)) : kind === 'pan' ? (pan === 0 ? 'centre' : `${pan < 0 ? 'L' : 'R'} ${Math.abs(pan)}`) : on ? 'on' : 'off';
  const field = AMS_PRESETS.includes(sel) ? 'live' : `presets["${sel}"]`;
  return {
    module, does, control: `CH ${ch} ${kind === 'lvl' ? 'LEVEL' : kind === 'pan' ? 'PAN' : 'ON'}`, value,
    range: `db −15 … +15 or null (off), one POST a side: L ${fmt(l)}, R ${fmt(r)}${!on && kind !== 'on' ? '; CH off: kept in the page until CH ON' : ''}`,
    method: 'POST', path: '/api/ams81', body: { slot, preset, side: 'L', ch, db: l },
    read: `/api/ams81 → ${slot}.${field}.L[${ch - 1}]`,
  };
}
