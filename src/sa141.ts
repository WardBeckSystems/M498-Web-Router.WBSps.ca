/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * M488 McCURDY SA141, the reel tape switcher: its 2 RU (rack units) front turned on end, in the ROUTER rack after the two
 * router racks. The legends are those printed on the two units photographed for sale in 2026 and, where a user's label
 * hides one, on the unit in the McCurdy 1977 catalog (pages 17 and 18, with the block diagram).
 *
 * The panel, as printed, and what each part does here:
 *   the `TELCO` key           (TAPE OUT `SEL`. printed under it) lit: the TAPE input goes out to `TELCO`, the telephone
 *                           line, and no longer to the selector's TAPE position (the catalog's block diagram).
 *   the INPUT `SEL`. switch   twenty positions: which source the selector's first position takes.
 *   the SOURCE `SEL`. knob    three positions, INPUT `SEL`., CART. and TAPE: what feeds programme.
 *   the window              the large white card: a masking tape on it names the source on the input selector's position
 *                           (a click writes on it).
 *   the OUTPUT `SEL`. key     1, OFF or 2: which of the two lines programme goes out on.
 *   `PGM` GAIN                -20 ... +10 decibels, on programme (the line output and the monitor).
 *   MON. GAIN               the monitor's level (fully left: off), over the `HDST` jack: a click plugs the headphones in,
 *                           and the monitor plays on the output the M470W picked for its headphones.
 *   the OFF / ON toggle     power. Off, the switcher sends nothing and the monitor is silent.
 *   the `SA` 141 badge, the speaker openings, the pilot lamp and the 0.25 S.B. (slow blow) fuse.
 *
 * Each source is a flow of the Audio Tap that the user picks: a click on the CART., TAPE or INPUT `SEL`. legend opens the
 * list of flows (an INPUT `SEL`. legend picks the flow of the position the switch is on). Each of the two lines is one
 * output of the Tap's router (outputs 1 ... 12, POST /api/router {out, inputs, gain_decibels}), picked at the foot of
 * the module; the telephone line is one too, picked at the `TELCO` legend. All are none at first: the switcher writes to
 * the Tap only when the user has picked an output, and only on a change. `PGM` GAIN is the router's gain of the line
 * output; an Audio Tap whose router has no gain gives it on the monitor only, and the knob says so. What goes where is in
 * sa141-route.ts.
 *
 * The monitor plays by the M470W's listening path (the shell's src/audio/flow-player.ts). It is silent after a reload
 * until the user turns MON. GAIN or plugs the headphones in (the browser's rule for sound). The panel stays in this browser.
 *
 * Why a separate file: the face loads when the ROUTER is first built (import() from web-router.ts mount), so it stays out
 * of the launch JavaScript; it puts its own slot after the hardware outputs (placeReelTapeSwitcher). Used by: web-router.ts.
 */

import { FlowPlayer, headphoneOutput, LEVEL_MINIMUM, LEVEL_MAXIMUM } from '../../src/audio/flow-player';
import { racks } from '../../src/audio/engine/racks';
import { openDotMenu, dotMenuOpenFrom, closeDotMenu, type DotChoice } from '../../src/views/xtm/lib/dot-select';
import { maskingTape, editTape, tapeStore } from '../../src/modules/masking-tape';
import { knobDefinitions, pointerKnob, setKnob, bindKnobs, tickRing, quarterInchJack, setJack, letterBadge, pointAround, knobAngle } from '../../src/views/xtm/controls/mccurdy-panel-parts';
import './sa141.css';
import { programmeFlow, routesOf, type RoutedPanel } from './sa141-route';
import { escapeMarkup } from '../../src/core/escape-markup';

/** The positions of the input selector. */
const CHANNELS = 20;
/** The source selector's positions. */
const SELECTOR = ['INPUT SEL.', 'CART.', 'TAPE'] as const;
/** The selector's sweep, in degrees (−45°, 0°, +45°). */
const SELECTOR_SWEEP = 90;
/** The programme gain's range, decibels. */
const PROGRAMME_LOWEST = -20, PROGRAMME_HIGHEST = 10;
/** The router outputs a line can be. */
const ROUTER_OUTPUTS = 12;
/** The localStorage key of the panel. */
const KEY = 'xtm.mccurdy.m488';
/** The masking tapes of the reels. */
const reelTapes = tapeStore('xtm.mccurdy.m488');

/** The panel as it is set: what the routing reads (sa141-route.ts), then what only the monitor needs. */
interface Panel extends RoutedPanel {
  monitorGain: number;
  headphones: boolean;
}

/** Reads the panel, or the defaults: nothing picked, the selector on the input selector, position 1, power on, both lines unpicked, OFF. */
const loadPanel = (): Panel => {
  const defaults: Panel = { cartFlow: '', tapeFlow: '', channelFlows: Array(CHANNELS).fill(''), inputSelect: 0, selector: 0, telco: false,
    programmeGain: 0, monitorGain: -12, headphones: false, power: true, line: 0, lineOutputs: [0, 0], telcoOutput: 0 };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Panel> & { output?: number; telcoFlow?: string };
    // a panel kept before the two lines had one output: it becomes line 1, selected, so the route the user picked stays
    if (stored.output && !stored.lineOutputs) { stored.line = 1; stored.lineOutputs = [stored.output, 0]; }
    delete stored.output;
    // TELCO was a source once; it is where TAPE goes out now
    delete stored.telcoFlow;
    const kept = { ...defaults, ...stored } as Panel;
    kept.channelFlows = Array.from({ length: CHANNELS }, (_, channelIndex) => String(kept.channelFlows?.[channelIndex] ?? ''));
    return kept;
  } catch { return defaults; }
};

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
/** A legend that picks a flow, or the output of TELCO (data-mc-pick). */
const pickLegend = (pick: string, left: number, top: number, words: string, size = 8.5, anchor = 'middle', does = 'pick its flow') =>
  `<g data-mc-pick="${pick}" role="button" tabindex="0" aria-label="${escapeMarkup(words)}: ${does}" style="cursor:pointer" class="mc-sa-pick">${silk(left, top, words, size, anchor)}</g>`;

/** The face's size in its SVG units. */
const WIDTH = 330, HEIGHT = 520;
/** The window: the large white card. */
const CARD = { left: 22, top: 232, width: 286, height: 76 };

/** A legend that sets the OUTPUT `SEL`. key (data-mc-line: 1, 0 for OFF, or 2). */
const lineLegend = (line: number, left: number, top: number, words: string) =>
  `<g data-mc-line="${line}" role="button" tabindex="0" aria-label="OUTPUT SEL. ${words}" style="cursor:pointer" class="mc-sa-pick"><rect x="${left - 9}" y="${top - 10}" width="18" height="13" fill="transparent"/>${silk(left, top, words, 9)}</g>`;

/** Gives the SVG (Scalable Vector Graphics) of the SA141's face. */
function faceSvg(): string {
  const channelNumbers = Array.from({ length: CHANNELS }, (_, channelIndex) => {
    const [left, top] = pointAround(245, 88, 40, knobAngle(channelIndex / (CHANNELS - 1)));
    return silk(left, top + 2.5, String(channelIndex + 1), 6.5);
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
    ${pickLegend('telco', 80, 56, 'TELCO', 9.5, 'start', 'pick its router output')}
    ${silk(60, 92, 'TAPE OUT SEL.', 8.5)}
    ${pickLegend('channel', 245, 24, 'INPUT SEL.', 9.5)}
    ${channelNumbers}
    ${pointerKnob('mc488', 'input', 'INPUT SEL.', 245, 88, 22)}
    ${pickLegend('channel', 118, 168, 'INPUT', 8, 'end')}
    ${pickLegend('channel', 118, 177, 'SEL.', 8, 'end')}
    ${pickLegend('cart', 165, 148, 'CART.', 8.5)}
    ${pickLegend('tape', 212, 172, 'TAPE', 8.5, 'start')}
    ${selectorTicks}
    ${pointerKnob('mc488', 'selector', 'SOURCE SEL.', 165, 182, 17)}
    ${silk(165, 215, 'SOURCE SEL.', 8.5)}
    <rect x="${CARD.left - 5}" y="${CARD.top - 5}" width="${CARD.width + 10}" height="${CARD.height + 10}" rx="2" fill="#1a1a1a"/>
    <rect x="${CARD.left}" y="${CARD.top}" width="${CARD.width}" height="${CARD.height}" fill="url(#mc488-card)"/>
    <path d="M${CARD.left + CARD.width / 2} ${CARD.top + 2}V${CARD.top + CARD.height - 2}" stroke="#c9c8c2" stroke-width="1"/>
    ${silk(90, 323, 'OUTPUT SEL.', 9)}
    ${squareKey('line', 'OUTPUT SEL.', 77, 330, 26)}
    ${lineLegend(1, 63, 347, '1')}
    ${lineLegend(2, 117, 347, '2')}
    ${lineLegend(0, 90, 369, 'OFF')}
    <path d="M90 372V377" stroke="#f1f1ec" stroke-width="1.2"/>
    ${silk(90, 387, 'PGM GAIN', 9)}
    ${tickRing(90, 415, 18, 23, 9, undefined, '#f1f1ec')}
    ${pointerKnob('mc488', 'programme', 'PGM GAIN', 90, 415, 14)}
    ${tickRing(240, 350, 20, 27, 9, undefined, '#f1f1ec')}
    ${pointerKnob('mc488', 'monitor', 'MON. GAIN', 240, 350, 16)}
    ${silk(240, 390, 'MON. GAIN', 9)}
    <path d="M240 394V402" stroke="#f1f1ec" stroke-width="1.2"/>
    ${silk(240, 412, 'HDST', 8.5)}
    ${quarterInchJack('mc488', 'headphones', 'HDST: plug the headphones in or out', 240, 427, 10)}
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
    <circle class="mc-sa-lamp" cx="284" cy="496" r="7" stroke="#3d3d40" stroke-width="2"/>
    <circle cx="308" cy="496" r="8" fill="#151517" stroke="#4a4a4d"/><path d="M302 496H314M308 490V502" stroke="#3a3a3d" stroke-width="2"/>
    ${silk(308, 514, '0.25 S.B.', 7)}
    ${silk(308, 484, 'FUSE', 5.5)}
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
  // Three modules wide (user, 2026-12-30: "it should be 3 MU wide").
  slot.dataset.rackUnits = '3';
  slot.style.setProperty('--rack-units', '3');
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
  /** The user has turned MON. GAIN or plugged the headphones in since the page loaded (sound starts only then). */
  let monitorAsked = false;
  slot.innerHTML = `<div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span data-homage="SA141">M488</span></div>
    <div class="mc-sa-well"><div class="mc-sa-box">${faceSvg()}<div class="mc-sa-card" data-mc-card></div></div></div>
    <button type="button" class="wbs-mod-does mc-sa-output" data-mc-output title="The router output of the line OUTPUT SEL. stands on: an output of the Tap's router (RTR 1 … 12), or none"></button>`;
  racks.watch(slot); // the flows for the pickers, only while the rack shows
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(panel)); } catch { /* a private window */ } };
  /** Gives the router output the OUTPUT `SEL`. key stands on (0 = none: OFF, or a line with no output picked). */
  const selectedOutput = () => (panel.line ? panel.lineOutputs[panel.line - 1] ?? 0 : 0);
  /** The router outputs that the switcher drives (so that one it leaves is cleared). */
  let driven = new Set<number>();
  /** The Tap's router has no gain (an older Tap): `PGM` GAIN is heard on the monitor only. */
  let routerWithoutGain = false;
  /** Sends what the panel routes to the router, and clears what it left. Only on a change by the user. */
  const route = () => {
    const post = (out: number, inputs: string[], gainDecibels: number) => fetch(`${daemonUrl}/api/router`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ out, inputs, gain_decibels: gainDecibels }) })
      .then(async (response) => {
        const answer = response.ok ? await response.json() as { outputs?: { gain_decibels?: number }[] } : null;
        if (answer?.outputs?.[out - 1]) { routerWithoutGain = answer.outputs[out - 1]!.gain_decibels === undefined; paint(); }
      }).catch(() => {});
    const routes = routesOf(panel);
    for (const output of driven) if (!routes.has(output)) void post(output, [], 0);
    for (const [output, { inputs, gain_decibels: gainDecibels }] of routes) void post(output, inputs, gainDecibels);
    driven = new Set(routes.keys());
  };
  /** Sets the monitor from the panel: programme's flow, the programme gain plus the monitor gain, power, the jack. */
  const listen = () => {
    const flow = programmeFlow(panel);
    if (flow && flow !== monitor.saved.flow) monitor.setFlow(flow);
    monitor.setLevel(panel.monitorGain <= LEVEL_MINIMUM ? LEVEL_MINIMUM : Math.min(LEVEL_MAXIMUM, panel.monitorGain + panel.programmeGain));
    const playing = monitorAsked && panel.power && !!flow && panel.monitorGain > LEVEL_MINIMUM;
    if (playing && !monitor.on) monitor.setSink(panel.headphones ? headphoneOutput() : '');
    monitor.set(playing);
  };
  const paint = () => {
    setKnob(slot, 'input', panel.inputSelect / (CHANNELS - 1), `${panel.inputSelect + 1}: ${flowName(panel.channelFlows[panel.inputSelect] ?? '')}`);
    setKnob(slot, 'selector', panel.selector / 2, `${SELECTOR[panel.selector]}: ${flowName(panel.selector === 1 ? panel.cartFlow : panel.selector === 2 ? panel.tapeFlow : panel.channelFlows[panel.inputSelect] ?? '')}`, SELECTOR_SWEEP);
    setKnob(slot, 'programme', (panel.programmeGain - PROGRAMME_LOWEST) / (PROGRAMME_HIGHEST - PROGRAMME_LOWEST), `${panel.programmeGain > 0 ? '+' : ''}${panel.programmeGain} dB${routerWithoutGain ? ' (monitor only: this Audio Tap has no router gain)' : ''}`);
    setKnob(slot, 'monitor', (panel.monitorGain - LEVEL_MINIMUM) / (LEVEL_MAXIMUM - LEVEL_MINIMUM), panel.monitorGain <= LEVEL_MINIMUM ? 'OFF' : `${panel.monitorGain > 0 ? '+' : ''}${panel.monitorGain} dB`);
    setJack(slot, 'headphones', panel.headphones);
    const telcoKey = slot.querySelector('[data-mc-key="telco"]');
    telcoKey?.setAttribute('aria-checked', String(panel.telco));
    telcoKey?.classList.toggle('mc-lit', panel.telco);
    telcoKey?.setAttribute('aria-label', `TELCO: TAPE out to ${panel.telcoOutput ? `RTR ${panel.telcoOutput}` : 'no output'}`);
    // the lever leans toward the line it stands on: 1 to the left, OFF in the middle, 2 to the right
    const lineKey = slot.querySelector('[data-mc-key="line"]');
    lineKey?.setAttribute('aria-checked', String(panel.line !== 0));
    lineKey?.setAttribute('aria-label', `OUTPUT SEL.: ${panel.line || 'OFF'}`);
    lineKey?.querySelector('.mc-sa-cap')?.setAttribute('transform', `translate(${panel.line === 1 ? -4 : panel.line === 2 ? 4 : 0} 0)`);
    slot.querySelector('.mc-sa-lamp')?.classList.toggle('mc-lit', panel.power);
    const power = slot.querySelector('[data-mc-power]');
    power?.setAttribute('aria-checked', String(panel.power));
    power?.querySelector('.mc-sa-bat')?.setAttribute('d', panel.power ? 'M236 496L236 484' : 'M236 496L236 508');
    const card = slot.querySelector<HTMLElement>('[data-mc-card]');
    const reel = `reel${panel.inputSelect + 1}`;
    if (card && !card.querySelector('.mtape-in') && card.dataset.reel !== `${reel}|${reelTapes.text[reel] ?? ''}|${reelTapes.colours[reel] ?? ''}`) {
      card.dataset.reel = `${reel}|${reelTapes.text[reel] ?? ''}|${reelTapes.colours[reel] ?? ''}`;
      card.innerHTML = maskingTape(reelTapes, reel, `TAPE ${panel.inputSelect + 1}`, { className: 'mc-sa-tape' });
    }
    // the foot shows the line the lever stands on (line 1 while it is OFF) and picks that line's router output
    const button = slot.querySelector<HTMLElement>('[data-mc-output]');
    const line = panel.line || 1, lineOutput = panel.lineOutputs[line - 1];
    const words = `${line} \u2192 ${lineOutput ? `RTR ${lineOutput}` : 'NONE'}`;
    if (button && button.textContent !== words) button.textContent = words;
    slot.title = `M488 McCURDY SA141: programme = ${SELECTOR[panel.selector]} (${flowName(programmeFlow(panel))})${panel.power ? '' : ', OFF'}; out on ${selectedOutput() ? `line ${panel.line}, RTR ${selectedOutput()}` : 'no router output'}${panel.telco ? `; TAPE out to TELCO (${panel.telcoOutput ? `RTR ${panel.telcoOutput}` : 'no output picked'})` : ''}`;
  };
  /** A change of what feeds programme: kept, routed, heard, drawn. */
  const changed = (routeIt = true) => { save(); if (routeIt) route(); listen(); paint(); };
  bindKnobs(slot, (key) => {
    if (key === 'input') return { steps: CHANNELS, now: () => panel.inputSelect, turn: (position) => { panel.inputSelect = Math.round(position); changed(); } };
    if (key === 'selector') return { steps: SELECTOR.length, now: () => panel.selector, turn: (position) => { panel.selector = Math.round(position); changed(); } };
    if (key === 'programme') return { now: () => (panel.programmeGain - PROGRAMME_LOWEST) / (PROGRAMME_HIGHEST - PROGRAMME_LOWEST), turn: (travel) => { const gain = Math.round(PROGRAMME_LOWEST + travel * (PROGRAMME_HIGHEST - PROGRAMME_LOWEST)); if (gain === panel.programmeGain) return; panel.programmeGain = gain; changed(); } };
    if (key === 'monitor') return { now: () => (panel.monitorGain - LEVEL_MINIMUM) / (LEVEL_MAXIMUM - LEVEL_MINIMUM), turn: (travel) => { panel.monitorGain = Math.round(LEVEL_MINIMUM + travel * (LEVEL_MAXIMUM - LEVEL_MINIMUM)); monitorAsked = true; changed(false); } };
    return undefined;
  });
  /** Opens the list of flows for a source; a pick sets it. */
  const pickFor = (anchor: HTMLElement, which: string) => {
    if (dotMenuOpenFrom(anchor)) { closeDotMenu(); return; }
    const current = which === 'cart' ? panel.cartFlow : which === 'tape' ? panel.tapeFlow : panel.channelFlows[panel.inputSelect] ?? '';
    const choices: DotChoice[] = [{ value: '', label: 'NONE', title: 'no flow' }, ...racks.flows.map((flow) => ({ value: flow.id, label: `${(flow.label || flow.id).toUpperCase()}${flow.channels ? ` (${flow.channels})` : ''}`, title: `${flow.id} · ${flow.rate / 1000} kHz` }))];
    if (current && !choices.some((choice) => choice.value === current)) choices.push({ value: current, label: `${current.toUpperCase()} (NOT HEARD)` });
    const label = which === 'channel' ? `SA141 INPUT ${panel.inputSelect + 1}` : `SA141 ${which.toUpperCase()}`;
    openDotMenu(anchor, choices, current, (flowId) => {
      if (which === 'cart') panel.cartFlow = flowId; else if (which === 'tape') panel.tapeFlow = flowId; else panel.channelFlows[panel.inputSelect] = flowId;
      changed();
    }, undefined, label);
  };
  /** Opens the list of router outputs, less the ones `taken` by another line; a pick is given to `set`. */
  const pickOutput = (anchor: HTMLElement, current: number, taken: number[], label: string, set: (output: number) => void) => {
    if (dotMenuOpenFrom(anchor)) { closeDotMenu(); return; }
    const choices: DotChoice[] = [{ value: '0', label: 'NONE', title: 'this line goes out nowhere' },
      ...Array.from({ length: ROUTER_OUTPUTS }, (_, outputIndex) => outputIndex + 1).filter((output) => !taken.includes(output))
        .map((output) => ({ value: String(output), label: `RTR ${output}`, title: `the Tap's router output ${output} (wbs-router-out-${output})` }))];
    openDotMenu(anchor, choices, String(current), (value) => { set(+value); changed(); }, undefined, label);
  };
  slot.addEventListener('click', (clickEvent) => {
    const target = clickEvent.target as Element;
    const tape = target.closest<HTMLElement>('.mtape[data-mtape]');
    if (tape) { clickEvent.stopPropagation(); editTape(tape, reelTapes, () => { const card = slot.querySelector<HTMLElement>('[data-mc-card]'); if (card) card.dataset.reel = ''; paint(); }, 16); return; }
    const key = target.closest<SVGGElement>('[data-mc-key]')?.dataset.mcKey;
    if (key === 'telco') { panel.telco = !panel.telco; changed(); return; }
    // the lever steps OFF, 1, 2; a legend beside it sets it at once
    if (key === 'line') { panel.line = (panel.line + 1) % 3; changed(); return; }
    const lineChoice = target.closest<SVGGElement>('[data-mc-line]')?.dataset.mcLine;
    if (lineChoice !== undefined) { panel.line = Number(lineChoice); changed(); return; }
    if (target.closest('[data-mc-jack]')) { panel.headphones = !panel.headphones; monitorAsked = true; monitor.setSink(panel.headphones ? headphoneOutput() : ''); changed(false); return; }
    if (target.closest('[data-mc-power]')) { panel.power = !panel.power; changed(); return; }
    const pick = target.closest<SVGGElement>('[data-mc-pick]');
    if (pick?.dataset.mcPick === 'telco') { pickOutput(pick as unknown as HTMLElement, panel.telcoOutput, panel.lineOutputs.filter(Boolean), 'SA141 TELCO', (output) => { panel.telcoOutput = output; }); return; }
    if (pick) { pickFor(pick as unknown as HTMLElement, pick.dataset.mcPick!); return; }
    const output = target.closest<HTMLElement>('[data-mc-output]');
    const line = panel.line || 1;
    if (output) pickOutput(output, panel.lineOutputs[line - 1] ?? 0, [panel.telcoOutput, panel.lineOutputs[2 - line] ?? 0].filter(Boolean), `SA141 LINE ${line}`, (picked) => { panel.lineOutputs[line - 1] = picked; });
  });
  slot.addEventListener('keydown', (keyEvent) => {
    if (keyEvent.key !== 'Enter' && keyEvent.key !== ' ') return;
    const target = keyEvent.target as Element;
    if (target.closest('[data-mc-key], [data-mc-jack], [data-mc-power], [data-mc-pick], [data-mc-line]')) { keyEvent.preventDefault(); target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  monitor.onChange(paint);
  racks.onChange?.(paint);
  driven = new Set(routesOf(panel).keys());
  paint();
}
