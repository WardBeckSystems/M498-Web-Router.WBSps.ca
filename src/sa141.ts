/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * M488 McCURDY SA141, the reel tape switcher, after the user's data sheet (p017.jpg, 2026-12-20, plan section 9): its
 * 2 RU (rack units) grey front turned on end, in the ROUTER rack after the two router racks.
 *
 * The panel, as printed, and what each part does here:
 *   the TELCO key           (TAPE-CHANNEL printed under it) lit: the telephone line feeds programme in place of the
 *                           selector (the telco goes to air on the tape channel).
 *   the input selector      the rotary switch with twelve positions: which tape channel (reel machine) the selector's
 *                           first position takes.
 *   the selector            three positions, printed for the input selector, CART and TAPE: what feeds programme: the tape channel of
 *                           the input selector, the cart, or the tape.
 *   the window              the large white card: a masking tape on it names the reel on the input selector's channel
 *                           (a click writes on it).
 *   the CUE key (ON)        lit: the operator listens to programme on this computer (the monitor).
 *   the programme gain      −20 … +10 decibels (heard on the monitor: see below).
 *   the monitor gain        the monitor's level (fully left: off).
 *   the headset jack        between the gains: a click plugs the headphones in: the monitor plays on the output the
 *                           M470W picked for its headphones in place of this computer's speakers.
 *   the OFF / ON toggle     power. Off, the switcher sends nothing and the monitor is silent.
 *   the SA 141 badge, the speaker slots, the second jack and the 1A fuse as on the sheet.
 *
 * The legends the sheet's small photo leaves unsure are guesses: CUE and ON at the lit key over the programme gain, the
 * headset legend at the jack between the gains (the sheet's back page would settle them).
 *
 * Each source is a flow of the Audio Tap that the user picks: a click on the TELCO, CART, TAPE or input selector legend
 * opens the list of flows (the input selector's legend picks the flow of the channel it is on). Programme goes out on
 * one output of the Tap's router (router outputs 1 … 12, POST /api/router {out, inputs: [flow]}), picked at the foot of
 * the module (none at first: the switcher writes to the Tap only when the user has picked an output, and only on a
 * change). The router sums at unity, so the programme gain acts on what the monitor hears, not on the router's output.
 *
 * The monitor plays by the M470W's listening path (the shell's src/audio/flow-player.ts). The panel stays in this browser;
 * CUE does not (after a reload the monitor is silent until CUE is pushed).
 *
 * Why a separate file: the face loads when the ROUTER is first built (import() from web-router.ts mount), so it stays out
 * of the launch JavaScript; it puts its own slot after the hardware outputs (placeReelTapeSwitcher). Used by: web-router.ts.
 */

import { FlowPlayer, headphoneOutput, LEVEL_MINIMUM, LEVEL_MAXIMUM } from '../../src/audio/flow-player';
import { racks } from '../../src/audio/engine/racks';
import { openDotMenu, dotMenuOpenFrom, closeDotMenu, type DotChoice } from '../../src/views/xtm/lib/dot-select';
import { maskingTape, editTape, tapeStore } from '../../src/modules/masking-tape';
import {
  escapeMarkup, knobDefinitions, pointerKnob, setKnob, bindKnobs, tickRing, quarterInchJack, setJack, letterBadge, pointAround, knobAngle,
} from '../../src/views/xtm/controls/mccurdy-panel-parts';
import './sa141.css';

/** The tape channels of the input selector. */
const CHANNELS = 12;
/** The selector's positions. */
const SELECTOR = ['INPUT SEL', 'CART', 'TAPE'] as const;
/** The selector's sweep, in degrees (−45°, 0°, +45°). */
const SELECTOR_SWEEP = 90;
/** The programme gain's range, decibels. */
const PROGRAMME_LOWEST = -20, PROGRAMME_HIGHEST = 10;
/** The router outputs programme can go out on. */
const ROUTER_OUTPUTS = 12;
/** The localStorage key of the panel. */
const KEY = 'xtm.mccurdy.m488';
/** The masking tapes of the reels. */
const reelTapes = tapeStore('xtm.mccurdy.m488');

/** The panel as it is set. */
interface Panel {
  /** The flows of TELCO, CART, TAPE and the twelve tape channels ('' = none picked). */
  telcoFlow: string; cartFlow: string; tapeFlow: string; channelFlows: string[];
  /** The input selector's channel, 0 … 11. */
  inputSelect: number;
  /** The selector, 0 … 2 (the input selector, CART, TAPE). */
  selector: number;
  telco: boolean;
  programmeGain: number;
  monitorGain: number;
  headphones: boolean;
  power: boolean;
  /** The router output programme goes out on, 1 … 12, or 0 for none. */
  output: number;
}

/** Reads the panel, or the defaults: nothing picked, the selector on the input selector, channel 1, power on, no output. */
const loadPanel = (): Panel => {
  const defaults: Panel = { telcoFlow: '', cartFlow: '', tapeFlow: '', channelFlows: Array(CHANNELS).fill(''), inputSelect: 0, selector: 0, telco: false,
    programmeGain: 0, monitorGain: -12, headphones: false, power: true, output: 0 };
  try {
    const kept = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Panel;
    kept.channelFlows = Array.from({ length: CHANNELS }, (_, channelIndex) => String(kept.channelFlows?.[channelIndex] ?? ''));
    return kept;
  } catch { return defaults; }
};

/** Gives the flow that feeds programme now ('' = none). */
const programmeFlow = (panel: Panel): string =>
  panel.telco ? panel.telcoFlow : panel.selector === 1 ? panel.cartFlow : panel.selector === 2 ? panel.tapeFlow : panel.channelFlows[panel.inputSelect] ?? '';

/** Gives a flow's short name: the Tap's label, else the id less its wbs-flow- start, or NONE. */
const flowName = (flowId: string): string => {
  if (!flowId) return 'NONE';
  const flow = racks.flows.find((candidate) => candidate.id === flowId);
  return (flow?.label || flowId.replace(/^wbs-flow-/, '')).toUpperCase();
};

/** Grey silk-screen text. */
const silk = (left: number, top: number, words: string, size = 8.5, anchor = 'middle', extra = '') =>
  `<text x="${left}" y="${top}" text-anchor="${anchor}" font-size="${size}" class="mc-sa-silk"${extra}>${escapeMarkup(words)}</text>`;
/** A square push key that lights; `key` names it (data-mc-key). */
const squareKey = (key: string, label: string, left: number, top: number, size: number) =>
  `<g class="mc-sa-key" data-mc-key="${key}" role="switch" tabindex="0" aria-label="${escapeMarkup(label)}" aria-checked="false" style="cursor:pointer">
    <rect x="${left - 2}" y="${top - 2}" width="${size + 4}" height="${size + 4}" rx="3" fill="#3a3a3a"/>
    <rect class="mc-sa-cap" x="${left}" y="${top}" width="${size}" height="${size}" rx="2"/>
    <rect x="${left + 2}" y="${top + 2}" width="${size - 4}" height="${size * 0.35}" rx="1.5" fill="#ffffff" opacity="0.35"/>
  </g>`;
/** A legend that picks a flow (data-mc-pick). */
const pickLegend = (pick: string, left: number, top: number, words: string, size = 8.5, anchor = 'middle') =>
  `<g data-mc-pick="${pick}" role="button" tabindex="0" aria-label="${escapeMarkup(words)}: pick its flow" style="cursor:pointer" class="mc-sa-pick">${silk(left, top, words, size, anchor)}</g>`;

/** The face's size in its SVG units. */
const WIDTH = 330, HEIGHT = 520;
/** The window: the large white card. */
const CARD = { left: 22, top: 232, width: 286, height: 76 };

/** Gives the SVG (Scalable Vector Graphics) of the SA141's face. */
function faceSvg(): string {
  const channelNumbers = Array.from({ length: CHANNELS }, (_, channelIndex) => {
    const [left, top] = pointAround(245, 88, 34, knobAngle(channelIndex / (CHANNELS - 1)));
    return silk(left, top + 3, String(channelIndex + 1), 7.5);
  }).join('');
  const slots = Array.from({ length: 16 }, (_, slotIndex) => `<rect x="${24 + slotIndex * 11}" y="440" width="5" height="62" rx="2.5" fill="#111111"/>`).join('');
  const selectorTicks = SELECTOR.map((_, position) => {
    const [innerLeft, innerTop] = pointAround(165, 182, 22, knobAngle(position / 2, SELECTOR_SWEEP));
    const [outerLeft, outerTop] = pointAround(165, 182, 27, knobAngle(position / 2, SELECTOR_SWEEP));
    return `<path d="M${innerLeft} ${innerTop}L${outerLeft} ${outerTop}" stroke="#f1f1ec" stroke-width="1.4"/>`;
  }).join('');
  return `<svg class="mc-sa-face" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="McCurdy SA141 front">
    ${knobDefinitions('mc488')}
    <defs><linearGradient id="mc488-card" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbf8"/><stop offset="1" stop-color="#e9e8e2"/></linearGradient></defs>
    ${squareKey('telco', 'TELCO', 36, 34, 34)}
    ${pickLegend('telco', 80, 56, 'TELCO', 9.5, 'start')}
    ${silk(60, 92, 'TAPE-CHANNEL', 8.5)}
    ${pickLegend('channel', 245, 30, 'INPUT \u2013 SEL.', 9.5)}
    ${channelNumbers}
    ${pointerKnob('mc488', 'input', 'INPUT \u2013 SEL.', 245, 88, 22)}
    ${pickLegend('channel', 118, 168, 'INPUT', 8, 'end')}
    ${pickLegend('channel', 118, 177, 'SEL.', 8, 'end')}
    ${pickLegend('cart', 165, 148, 'CART', 8.5)}
    ${pickLegend('tape', 212, 172, 'TAPE', 8.5, 'start')}
    ${selectorTicks}
    ${pointerKnob('mc488', 'selector', 'INPUT SEL / CART / TAPE', 165, 182, 17)}
    <rect x="${CARD.left - 5}" y="${CARD.top - 5}" width="${CARD.width + 10}" height="${CARD.height + 10}" rx="2" fill="#1a1a1a"/>
    <rect x="${CARD.left}" y="${CARD.top}" width="${CARD.width}" height="${CARD.height}" fill="url(#mc488-card)"/>
    <path d="M${CARD.left + CARD.width / 2} ${CARD.top + 2}V${CARD.top + CARD.height - 2}" stroke="#c9c8c2" stroke-width="1"/>
    ${squareKey('cue', 'CUE: listen on this computer', 36, 330, 30)}
    ${silk(74, 350, 'ON', 9, 'start')}
    ${silk(51, 378, 'CUE', 9)}
    ${silk(165, 336, 'PGM. GAIN', 9)}
    ${tickRing(165, 378, 24, 30, 9)}
    ${pointerKnob('mc488', 'programme', 'PGM. GAIN', 165, 378, 18)}
    ${silk(268, 336, 'MON. GAIN', 9)}
    ${tickRing(268, 378, 24, 30, 9)}
    ${pointerKnob('mc488', 'monitor', 'MON. GAIN', 268, 378, 18)}
    ${silk(51, 402, 'HDST.', 8.5)}
    ${quarterInchJack('mc488', 'headphones', 'HDST.: plug the headphones in or out', 51, 420, 11)}
    ${slots}
    ${letterBadge(262, 446, 40)}
    ${silk(262, 468, 'SA 141', 9)}
    <g class="mc-sa-power" data-mc-power role="switch" tabindex="0" aria-label="OFF / ON: power" aria-checked="false" style="cursor:pointer">
      <rect x="208" y="478" width="56" height="36" fill="transparent"/>
      ${silk(214, 499, 'OFF', 7.5, 'end')}
      <circle cx="236" cy="496" r="8" fill="#c5c8cc" stroke="#55585c"/><circle cx="236" cy="496" r="4.2" fill="#2a2b2e"/>
      <path class="mc-sa-bat" d="M236 496L236 484" stroke="#e8e9ec" stroke-width="3.4" stroke-linecap="round"/>
      ${silk(258, 499, 'ON', 7.5, 'start')}
    </g>
    <circle cx="284" cy="496" r="7" fill="#0c0c0d" stroke="#3d3d40" stroke-width="2"/>
    <circle cx="308" cy="496" r="8" fill="#151517" stroke="#4a4a4d"/><path d="M302 496H314M308 490V502" stroke="#3a3a3d" stroke-width="2"/>
    ${silk(308, 514, '1A', 7)}
  </svg>`;
}

/**
 * Puts the M488 in a new module after the router's hardware outputs (once) and starts it. `daemonUrl` is the Tap.
 * Why: web-router.ts calls it after the router's racks are drawn; the slot is made here so that the launch JavaScript
 * carries only the import() call.
 */
export function placeReelTapeSwitcher(container: HTMLElement, daemonUrl: string): void {
  const hardwareOutputs = container.querySelector('section.wr-hw-mod');
  if (!hardwareOutputs || container.querySelector('section.mc-sa141')) return;
  const slot = document.createElement('section');
  slot.className = 'wbs-mod mc-sa141';
  slot.dataset.rackUnits = '2';
  slot.style.setProperty('--rack-units', '2');
  slot.setAttribute('aria-label', 'M488 McCURDY SA141 reel tape switcher');
  // the foot is the user's pick (the programme output), so the face names its card itself (tools/build-module-cards.mjs)
  slot.dataset.card = 'McCurdy SA141 Reel Tape Switcher';
  hardwareOutputs.after(slot);
  mountReelTapeSwitcher(slot, daemonUrl);
}

/** Draws the SA141 in its slot and runs it. */
function mountReelTapeSwitcher(slot: HTMLElement, daemonUrl: string): void {
  const panel = loadPanel();
  const monitor = new FlowPlayer(`${KEY}.monitor`, { flow: '', level: LEVEL_MINIMUM });
  let cue = false;
  slot.innerHTML = `<div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span data-homage="SA141">M488</span></div>
    <div class="mc-sa-well"><div class="mc-sa-box">${faceSvg()}<div class="mc-sa-card" data-mc-card></div></div></div>
    <button type="button" class="wbs-mod-does mc-sa-output" data-mc-output title="Where programme goes out: an output of the Tap's router (RTR 1 … 12), or none"></button>`;
  racks.watch(slot); // the flows for the pickers, only while the rack shows
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(panel)); } catch { /* a private window */ } };
  /** The output programme went to last (so that a change clears it). */
  let sentTo = 0;
  /** Sends programme to the router output (or clears it). Only on a change by the user. */
  const route = () => {
    const flow = panel.power ? programmeFlow(panel) : '';
    const post = (out: number, inputs: string[]) => fetch(`${daemonUrl}/api/router`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ out, inputs }) }).catch(() => {});
    if (sentTo && sentTo !== panel.output) void post(sentTo, []);
    if (panel.output) void post(panel.output, flow ? [flow] : []);
    sentTo = panel.output;
  };
  /** Sets the monitor from the panel: programme's flow, the programme gain plus the monitor gain, CUE and power, the jack. */
  const listen = () => {
    const flow = programmeFlow(panel);
    if (flow && flow !== monitor.saved.flow) monitor.setFlow(flow);
    monitor.setLevel(panel.monitorGain <= LEVEL_MINIMUM ? LEVEL_MINIMUM : Math.min(LEVEL_MAXIMUM, panel.monitorGain + panel.programmeGain));
    const playing = cue && panel.power && !!flow && panel.monitorGain > LEVEL_MINIMUM;
    if (playing && !monitor.on) monitor.setSink(panel.headphones ? headphoneOutput() : '');
    monitor.set(playing);
  };
  const paint = () => {
    setKnob(slot, 'input', panel.inputSelect / (CHANNELS - 1), `${panel.inputSelect + 1}: ${flowName(panel.channelFlows[panel.inputSelect] ?? '')}`);
    setKnob(slot, 'selector', panel.selector / 2, `${SELECTOR[panel.selector]}: ${flowName(panel.selector === 1 ? panel.cartFlow : panel.selector === 2 ? panel.tapeFlow : panel.channelFlows[panel.inputSelect] ?? '')}`, SELECTOR_SWEEP);
    setKnob(slot, 'programme', (panel.programmeGain - PROGRAMME_LOWEST) / (PROGRAMME_HIGHEST - PROGRAMME_LOWEST), `${panel.programmeGain > 0 ? '+' : ''}${panel.programmeGain} dB`);
    setKnob(slot, 'monitor', (panel.monitorGain - LEVEL_MINIMUM) / (LEVEL_MAXIMUM - LEVEL_MINIMUM), panel.monitorGain <= LEVEL_MINIMUM ? 'OFF' : `${panel.monitorGain > 0 ? '+' : ''}${panel.monitorGain} dB`);
    setJack(slot, 'headphones', panel.headphones);
    for (const [key, lit, words] of [['telco', panel.telco, `TELCO: ${flowName(panel.telcoFlow)}`], ['cue', cue, 'CUE']] as [string, boolean, string][]) {
      const keyElement = slot.querySelector(`[data-mc-key="${key}"]`);
      keyElement?.setAttribute('aria-checked', String(lit));
      keyElement?.classList.toggle('mc-lit', lit);
      keyElement?.setAttribute('aria-label', words);
    }
    const power = slot.querySelector('[data-mc-power]');
    power?.setAttribute('aria-checked', String(panel.power));
    power?.querySelector('.mc-sa-bat')?.setAttribute('d', panel.power ? 'M236 496L236 484' : 'M236 496L236 508');
    const card = slot.querySelector<HTMLElement>('[data-mc-card]');
    const reel = `reel${panel.inputSelect + 1}`;
    if (card && !card.querySelector('.mtape-in') && card.dataset.reel !== `${reel}|${reelTapes.text[reel] ?? ''}|${reelTapes.col[reel] ?? ''}`) {
      card.dataset.reel = `${reel}|${reelTapes.text[reel] ?? ''}|${reelTapes.col[reel] ?? ''}`;
      card.innerHTML = maskingTape(reelTapes, reel, `TAPE ${panel.inputSelect + 1}`, { cls: 'mc-sa-tape' });
    }
    const output = slot.querySelector<HTMLElement>('[data-mc-output]');
    const outputText = `PGM \u2192 ${panel.output ? `RTR ${panel.output}` : 'NONE'}`;
    if (output && output.textContent !== outputText) output.textContent = outputText;
    slot.title = `M488 McCURDY SA141: programme = ${panel.telco ? 'TELCO' : SELECTOR[panel.selector]} (${flowName(programmeFlow(panel))})${panel.power ? '' : ', OFF'}; out on ${panel.output ? `RTR ${panel.output}` : 'no router output'}`;
  };
  /** A change of what feeds programme: kept, routed, heard, drawn. */
  const changed = (routeIt = true) => { save(); if (routeIt) route(); listen(); paint(); };
  bindKnobs(slot, (key) => {
    if (key === 'input') return { steps: CHANNELS, now: () => panel.inputSelect, turn: (position) => { panel.inputSelect = Math.round(position); changed(); } };
    if (key === 'selector') return { steps: SELECTOR.length, now: () => panel.selector, turn: (position) => { panel.selector = Math.round(position); changed(); } };
    if (key === 'programme') return { now: () => (panel.programmeGain - PROGRAMME_LOWEST) / (PROGRAMME_HIGHEST - PROGRAMME_LOWEST), turn: (travel) => { panel.programmeGain = Math.round(PROGRAMME_LOWEST + travel * (PROGRAMME_HIGHEST - PROGRAMME_LOWEST)); changed(false); } };
    if (key === 'monitor') return { now: () => (panel.monitorGain - LEVEL_MINIMUM) / (LEVEL_MAXIMUM - LEVEL_MINIMUM), turn: (travel) => { panel.monitorGain = Math.round(LEVEL_MINIMUM + travel * (LEVEL_MAXIMUM - LEVEL_MINIMUM)); changed(false); } };
    return undefined;
  });
  /** Opens the list of flows for a source; a pick sets it. */
  const pickFor = (anchor: HTMLElement, which: string) => {
    if (dotMenuOpenFrom(anchor)) { closeDotMenu(); return; }
    const current = which === 'telco' ? panel.telcoFlow : which === 'cart' ? panel.cartFlow : which === 'tape' ? panel.tapeFlow : panel.channelFlows[panel.inputSelect] ?? '';
    const choices: DotChoice[] = [{ value: '', label: 'NONE', title: 'no flow' }, ...racks.flows.map((flow) => ({ value: flow.id, label: `${(flow.label || flow.id).toUpperCase()}${flow.channels ? ` (${flow.channels})` : ''}`, title: `${flow.id} · ${flow.rate / 1000} kHz` }))];
    if (current && !choices.some((choice) => choice.value === current)) choices.push({ value: current, label: `${current.toUpperCase()} (NOT HEARD)` });
    const label = which === 'channel' ? `SA141 TAPE CHANNEL ${panel.inputSelect + 1}` : `SA141 ${which.toUpperCase()}`;
    openDotMenu(anchor, choices, current, (flowId) => {
      if (which === 'telco') panel.telcoFlow = flowId; else if (which === 'cart') panel.cartFlow = flowId; else if (which === 'tape') panel.tapeFlow = flowId; else panel.channelFlows[panel.inputSelect] = flowId;
      changed();
    }, undefined, label);
  };
  const pickOutput = (anchor: HTMLElement) => {
    if (dotMenuOpenFrom(anchor)) { closeDotMenu(); return; }
    const choices: DotChoice[] = [{ value: '0', label: 'NONE', title: 'programme goes out nowhere' },
      ...Array.from({ length: ROUTER_OUTPUTS }, (_, outputIndex) => ({ value: String(outputIndex + 1), label: `RTR ${outputIndex + 1}`, title: `the Tap's router output ${outputIndex + 1} (wbs-router-out-${outputIndex + 1})` }))];
    openDotMenu(anchor, choices, String(panel.output), (value) => { panel.output = +value; changed(); }, undefined, 'SA141 PGM OUT');
  };
  slot.addEventListener('click', (clickEvent) => {
    const target = clickEvent.target as Element;
    const tape = target.closest<HTMLElement>('.mtape[data-mtape]');
    if (tape) { clickEvent.stopPropagation(); editTape(tape, reelTapes, () => { const card = slot.querySelector<HTMLElement>('[data-mc-card]'); if (card) card.dataset.reel = ''; paint(); }, 16); return; }
    const key = target.closest<SVGGElement>('[data-mc-key]')?.dataset.mcKey;
    if (key === 'telco') { panel.telco = !panel.telco; changed(); return; }
    if (key === 'cue') { cue = !cue; changed(false); return; }
    if (target.closest('[data-mc-jack]')) { panel.headphones = !panel.headphones; monitor.setSink(panel.headphones ? headphoneOutput() : ''); changed(false); return; }
    if (target.closest('[data-mc-power]')) { panel.power = !panel.power; changed(); return; }
    const pick = target.closest<SVGGElement>('[data-mc-pick]');
    if (pick) { pickFor(pick as unknown as HTMLElement, pick.dataset.mcPick!); return; }
    const output = target.closest<HTMLElement>('[data-mc-output]');
    if (output) pickOutput(output);
  });
  slot.addEventListener('keydown', (keyEvent) => {
    if (keyEvent.key !== 'Enter' && keyEvent.key !== ' ') return;
    const target = keyEvent.target as Element;
    if (target.closest('[data-mc-key], [data-mc-jack], [data-mc-power], [data-mc-pick]')) { keyEvent.preventDefault(); target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  monitor.onChange(paint);
  racks.onChange?.(paint);
  sentTo = panel.output;
  paint();
}
