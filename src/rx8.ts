/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The receivers `RX` 1 … `RX` 16 (the receivers tab, two racks of eight) and the RX-8 (eight of them on one module, the
 * Tap's own page).
 *
 * Why: the user asked for it (user, 2026-12-06: "a module that is 8 receivers. slot 1. then each is a red drop down" …
 * "8 inputs, 8 ams that are in the back ground" … "when a receiver has a fold down I would like a stereo transmit created of
 * its mix" … "r8 is just selectors and renamers. so receive name, then new alias"). Why a separate file: the RX-8
 * has its own state and API (Application Programming Interface) calls. web-router.ts makes it and passes it the replies of the Tap.
 *
 * - Each line has the red picker (the stream received, by its received name) and below it the yellow alias
 *   (8 characters, typed on the dot keyboard).
 * - A stream picked: the Tap receives it on its slot rx1 … rx8, folds it to stereo with the AMS-81 of that slot in
 *   the background (preset A, saved in the Tap), and sends the fold-down as its own stereo AES67 transmitter
 *   (.23 … .30). The alias names the transmitter (s=), and i= tells what it carries. No stream picked: all three stop.
 * - The alias is the name of the receiver everywhere: the pickers of the AMS-81s (which list the eight lines), the
 *   router, the transmitter.
 *
 * The receivers `RX` 1 … `RX` 16 (user, 2026-12-08: "I would like 2 racks of recievers", "16... so 8 and 8", "they should
 * have red drop down selectors, then a vu meter set then a AMS (Ward-Beck AMS-81 fold-down module (a model name, like CM-15)) button"), a unit each (receiveModules): the `RX` module (the red
 * picker, its yellow alias, the AMS-81 keys, the `CH` 8 key that puts the line on router `CH` 8, lit while it is there, one
 * line at a time) and its own AMS-81 (user, 2026-12-13: "the receivers should come in and hit an AMS8", "all of them",
 * "then a 2 mix is created of the multichannel"). The Tap receives sixteen (rx1 … rx16), each folded by its AMS-81 to
 * the 2-mix flow wbs-rx<n>-ams81 and sent (.23 … .30, .45 … .52).
 *
 * The module is the S482, the audio monitor (user, 2026-12-16: "rename RX1 to be the S482. this is the audio monitor
 * with 4 presets, each can be 8 inputs and it folds down to stereo"): the presets A-D each keep a stream of up to eight
 * channels with its faders, `CH` ONs and pans. `RX` 1 … `RX` 16 stay the names of the lines (the router, the Tap's slots).
 *
 * Since 2026-12-13 the receivers tab holds only these (user: "remove `RX` 1-16 and change receivers into receivers 1-8
 * and 9-16, kybosh the other `RX`"): the RX-8 module left it, so each RX-n carries the alias the RX-8 had; its `CH` key is
 * the `CH` 8 key. The RX-8 module stays for the Tap's own page (src/tap/rx8-host.ts). The saved picks and aliases keep
 * their keys (wr.rx8Choice, wr.rx8Alias).
 */

import { receiverPickerHtml, showMoreStreams, type ReceiverStream } from './receiver';
import { ams81Modules, AMS_PAIRS, AMS_PRESETS } from './ams81';
import { setDotName, setDotAlarm, clearDotAlarm } from '../../src/views/xtm/lib/dot-name';
import { openDotKeyboard } from '../../src/views/xtm/lib/dot-keyboard';
import { askText } from '../../src/modules/ask-text';

/** The lines of the RX-8 module. Why: the module shows eight lines. */
export const RX8 = 8;
/** The lines of the two receiver racks. Why: the Tap receives sixteen (rx1 … rx16). */
export const RECEIVE_LINES = 16;
/** Gives the slot of line `n` (0 …) in the Tap: receive<n+1>. Why: POST /api/receiver names the slot. */
export const receive8Slot = (line: number) => `rx${line + 1}`;
/** Gives the AMS-81 fold-down flow of line `n`: wbs-rx<n+1>-ams81. Why: the router and the transmitters take this flow. */
export const receive8Fold = (line: number) => `wbs-rx${line + 1}-ams81`;

/** The localStorage key of the streams of the lines. Why: the picks stay after a reload. */
const CHOICE_KEY = 'wr.rx8Choice';
/** The localStorage key of the aliases. Why: the names stay after a reload. */
const ALIAS_KEY = 'wr.rx8Alias';
/** The width of an alias: 8 characters of yellow dot matrix (the same as the inputs of the M498). Why: the alias screens and the keyboard use it. */
export const ALIAS_COLUMNS = 8;
/** The indexes of all lines. Why: the state has one entry for each line. */
const lines = [...Array(RECEIVE_LINES).keys()];
/** The indexes of the lines of the RX-8 module. Why: the module draws these lines. */
const receive8Lines = [...Array(RX8).keys()];

/** Gives a yellow alias screen (`attr`: its data attribute, line `n`, `who`: for its labels). Why: the RX-8 and the M498 inputs use it. */
export function aliasHtml(attribute: string, line: number, who: string): string {
  return `<span class="wr-rx8-alias dm-name" ${attribute}="${line}" role="button" tabindex="0" aria-label="${who} alias" title="${who}: its name everywhere (click to type it)"></span>`;
}

/** Draws an alias screen: the name in yellow, or a fault as the yellow dot alarm (its message is the tooltip). Why: the RX-8 and the M498 inputs use it. */
export function renderAlias(element: Element | null, alias: string, error?: string | null): void {
  if (error) setDotAlarm(element, error, ALIAS_COLUMNS);
  else { clearDotAlarm(element); setDotName(element, alias, ALIAS_COLUMNS, 'yellow'); }
}

/** Opens the dot keyboard for a new alias (`others`: the names already given, offered as words). Why: a click on an alias screen calls it. */
export function askAlias(title: string, value: string, others: string[], done: (value: string) => void): void {
  openDotKeyboard({ title, value, maximum: ALIAS_COLUMNS, words: others.filter(Boolean), done });
}

/** Gives the RX-8 module: a red picker and a yellow alias on each line. Why: the Tap's own page shows it (src/tap/rx8-host.ts). */
export function receive8Module(): string {
  return `<section class="wbs-mod wr-rx8" aria-label="RX-8: eight receivers, each folded to stereo and sent">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>RX-8</span></div>
    <div class="wr-rx8-lines">${receive8Lines.map((line) => `<div class="wr-rx8-line">
      <select class="wr-rx8-pick" data-rx8-pick="${line}" aria-label="RX ${line + 1} stream"><option value="">Choose a stream…</option></select>
      <div class="wr-rx8-row">${aliasHtml('data-rx8-alias', line, `RX ${line + 1}`)}<button type="button" class="wr-rx8-ch" data-rx8-ch="${line}" aria-label="RX ${line + 1}: the router channel that listens to it" title="RX ${line + 1} on the router: CH 8 (the AMS-81) or none">–</button></div>
    </div>`).join('')}</div>
  </section>`;
}

/**
 * Gives the receivers `RX` 1 … `RX` 16, each one 5-wide unit (`data-rack-units` 5: two to a rack of ten, kept together):
 * the `RX` module (the red picker, its yellow alias, the AMS-81's preset keys A-D and Lo/Ro, its pair keys, the `CH` 8 key)
 * and its own AMS-81 (four pair modules: a fader, a pan and `CH` ON per channel, the channel's meter beside its fader).
 * `data-rack-group-name` names the tabs by the receivers on them (rack-ratio.ts: RECEIVERS 1-2 …).
 *
 * Why: the user asked for two racks of receivers (2026-12-08), then for an AMS-81 on each (2026-12-13: "the receivers
 * should come in and hit an AMS8", "all of them", "then a 2 mix is created of the multichannel"). The 2-mix is the
 * Tap's flow wbs-rx<n>-ams81, what the router takes from the line. The micro POD-22 bars left the `RX` module: the
 * AMS-81's meters show the same channels (less is more).
 */
export function receiveModules(): string {
  const keys = (line: number, values: string[], className: string, label: string) =>
    `<div class="wr-ams-btns wr-ams-top ${className}" role="group" aria-label="RX ${line + 1} AMS-81 ${label}">${values.map((value) => `<button type="button" class="wr-ams-btn${AMS_PRESETS.includes(value) ? ' wr-ams-preset' : ''}" data-ams-sel="${value === 'Lo/Ro' ? 'LoRo' : value}" aria-pressed="false"${AMS_PRESETS.includes(value) ? ` title="Preset ${value}: tap to recall, hold to store the stream, faders, CH ONs and pans"` : ''}><span>${value}</span></button>`).join('')}</div>`;
  return lines.map((line) => `<div class="wr-rx-unit" data-rack-units="5" data-rack-group="rx" data-rack-group-name="${line + 1}">
  <section class="wbs-mod wr-rxl" data-ams="${receive8Slot(line)}" aria-label="S482 audio monitor ${line + 1}: its stream, its name, four presets, its AMS-81">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>S482</span></div>
    <select class="wr-rx8-pick wr-rxl-pick" data-dm-cols="8" data-rx8-pick="${line}" aria-label="RX ${line + 1} stream"><option value="">RX-${line + 1}</option></select>
    ${aliasHtml('data-rx8-alias', line, `RX ${line + 1}`)}
    <canvas class="wr-rxl-eye" data-rx-eye="wbs-rx${line + 1}" width="320" height="320" role="img" aria-label="RX ${line + 1} audio flux capacitor" title="The audio flux capacitor: 1/2, 3/4, 5/6 and 7/8 a quarter turn apart, 15 s for each quadrant; 1/2 is at the top at each minute. Inside 1 3 5 7, outside 2 4 6 8"></canvas>
    <div class="wr-rxl-keys">${keys(line, [...AMS_PRESETS, 'Lo/Ro'], 'wr-rxl-presets', 'presets')}${keys(line, AMS_PAIRS, 'wr-ams-pairkeys', 'pairs')}</div>
    <button type="button" class="wbs-key wr-rxl-ams" data-rx8-ams="${line}" aria-pressed="false" title="RX ${line + 1} on router CH 8 (its 2-mix): POST /api/receiver {slot: network, …its stream}">CH 8</button>
    <div class="wbs-mod-does">AUDIO MONITOR ${line + 1}</div>
  </section>
  ${ams81Modules(receive8Slot(line), `RX ${line + 1}`, `wbs-rx${line + 1}`, true)}
</div>`).join('');
}

/** What the RX-8 needs from the router. Why: rx8.ts does not import web-router.ts. */
export interface Receive8Host {
  daemonUrl(): string;
  all(): ReceiverStream[];
  streams(): ReceiverStream[];
  mxl(): ReceiverStream[];
  /** Gives the body of POST /api/receiver for `ref` on `slot` (label = the name in the Tap). */
  body(slot: string, reference: string, label: string): Record<string, unknown>;
  /** Tells the router that the lines changed (names, streams), so that it draws what shows them. */
  changed(): void;
  /** Gives the receiver rows of the router (7 = `CH` 8) that listen to stream `ref`. */
  channels(reference: string): number[];
  /** Sets receiver row `idx` to stream `ref` ('' = off). */
  assign(index: number, reference: string): void;
}

/** The state of one line from GET /api/receiver. Why: the alias screens show faults from it. */
interface LineState { active: boolean; reference?: string; error?: string | null; hint?: string | null; status?: string; channels?: number; labels?: string[] }

/** The state of the RX-8: the stream and the alias of each line, and what the Tap tells. Why: the router makes one in the receivers tab. */
export class Receive8 {
  private choice: string[] = Array(RECEIVE_LINES).fill('');
  private alias: string[] = Array(RECEIVE_LINES).fill('');
  private st: LineState[] = lines.map(() => ({ active: false }));
  private startedAt: number[] = Array(RECEIVE_LINES).fill(0);
  private key = '';

  /** The module's element, once the RECEIVERS view is built. */
  private element: HTMLElement | null = null;

  /**
   * Reads the saved picks and aliases. Why: web-router.ts makes it at the start, so the lines exist before their view
   * is built: DISCOVERY puts a stream on a line, and a line that the Tap lost starts again (Ward-Beck-Audio-Tap#133).
   */
  constructor(private host: Receive8Host) {
    try {
      const choice = JSON.parse(localStorage.getItem(CHOICE_KEY) || '[]');
      const alias = JSON.parse(localStorage.getItem(ALIAS_KEY) || '[]');
      lines.forEach((line) => { if (typeof choice[line] === 'string') this.choice[line] = choice[line]; if (typeof alias[line] === 'string') this.alias[line] = alias[line]; });
    } catch { /* ignore */ }
  }

  /** Connects the pickers, the aliases and the keys of `element`, and fills them. Why: the RECEIVERS view is built when first shown. */
  attach(element: HTMLElement): void {
    this.element = element;
    this.key = '';
    element.addEventListener('change', async (domEvent) => {
      const target = domEvent.target as HTMLSelectElement;
      if (target.dataset?.rx8Pick === undefined) return;
      const line = +target.dataset.rx8Pick;
      if (target.value === '__more') { showMoreStreams(target, this.choice[line], () => { this.key = ''; this.render(); }); return; }
      if (target.value === '__ip' || target.value === '__sdp') {
        // By hand: one line of text (address : port, or an SDP (Session Description Protocol)), as the large receivers took it.
        const value = (await askText(target.value === '__ip' ? 'Address : port (e.g. 239.1.2.3:5004/8ch/L24)' : 'Paste the SDP'))?.trim();
        if (!value) { target.value = this.choice[line]; return; }
        this.choice[line] = value;
      } else this.choice[line] = target.value;
      this.save();
      this.key = '';
      if (this.choice[line]) this.start(line); else this.stop(line);
      this.render();
      this.host.changed();
    });
    const rename = (domEvent: Event) => {
      const action = (domEvent.target as HTMLElement).closest<HTMLElement>('[data-rx8-alias]');
      if (!action) return;
      if (domEvent instanceof KeyboardEvent && domEvent.key !== 'Enter' && domEvent.key !== ' ') return;
      domEvent.preventDefault();
      const line = +action.dataset.rx8Alias!;
      askAlias(`RX ${line + 1}`, this.alias[line], this.alias, (value) => {
        this.alias[line] = value;
        this.save();
        this.transmit(line, !!this.choice[line]);
        this.render();
        this.host.changed();
      });
    };
    // The `CH` key beside the alias: `CH` 8 takes this line (the AMS-81), or none.
    element.addEventListener('click', (domEvent) => {
      const button = (domEvent.target as HTMLElement).closest<HTMLElement>('[data-rx8-ch]');
      if (!button) return;
      const line = +button.dataset.rx8Ch!, reference = this.choice[line];
      if (!reference) return;
      const on = this.host.channels(reference);
      const next = on.includes(7) ? -1 : 7; // `CH` 8 only: `CH` 9 (MoIP) left the router (2026-12-08).
      for (const index of on) this.host.assign(index, '');
      if (next > 0) this.host.assign(next, reference);
      this.host.changed();
    });
    // The AMS key of a receiver: its line on `CH` 8 (the AMS-81 and its faders); a second push turns it off. `CH` 8 takes
    // one stream, so one key is lit.
    element.addEventListener('click', (domEvent) => {
      const button = (domEvent.target as HTMLElement).closest<HTMLElement>('[data-rx8-ams]');
      if (!button) return;
      const reference = this.choice[+button.dataset.rx8Ams!];
      if (!reference) return;
      const on = this.host.channels(reference).includes(7);
      this.host.assign(7, on ? '' : reference);
      this.host.changed();
    });
    element.addEventListener('click', rename);
    element.addEventListener('keydown', rename);
  }

  /** Keeps the picks and the aliases in this browser. Why: they stay after a reload. */
  private save(): void {
    try { localStorage.setItem(CHOICE_KEY, JSON.stringify(this.choice)); localStorage.setItem(ALIAS_KEY, JSON.stringify(this.alias)); } catch { /* ignore */ }
  }

  /** Sends a POST to the Tap and gives its JSON (JavaScript Object Notation) reply. Why: the start, the stop and the transmitter use it. */
  private post(path: string, body: Record<string, unknown>): Promise<any> {
    return fetch(`${this.host.daemonUrl()}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((response) => (response.ok ? response.json() : Promise.reject()));
  }

  /** Gives the received name of the stream of line `n` (the announced session, the MXL (Media eXchange Layer) flow, what was typed). Why: a line without an alias shows it. */
  private received(line: number): string {
    const reference = this.choice[line];
    return this.host.all().find((stream) => stream.id === reference)?.name ?? (reference.startsWith('mxl:') ? reference.slice(4) : reference.startsWith('v=') ? /^s=(.*)$/m.exec(reference)?.[1]?.trim() || 'custom SDP' : reference.split('/')[0]);
  }

  /** Gives the name of line `n`: its alias, else what it receives. Why: the router and the pickers show it. */
  name(line: number): string {
    return this.alias[line] || (this.choice[line] ? this.received(line) : `RX ${line + 1}`);
  }

  /** Gives the alias of the line that receives `ref` ('' when none). Why: the router names that stream by it. */
  aliasOf(reference: string): string {
    const line = lines.find((line) => this.choice[line] && this.choice[line] === reference && this.alias[line]);
    return line === undefined ? '' : this.alias[line];
  }

  /** Makes line `n` receive `ref` (a router input picked a stream: the RX-8 line below it takes it). Why: the M498 pickers call it. */
  assign(line: number, reference: string): void {
    if (this.choice[line] === reference) return;
    this.choice[line] = reference;
    this.save();
    this.key = '';
    if (reference) this.start(line); else this.stop(line);
    this.render();
    this.host.changed();
  }

  /** Gives each line: its name and if it receives. Why: the `RX` key of DISCOVERY lists them. */
  lines(): { line: number; name: string; busy: boolean; reference: string }[] {
    return lines.map((line) => ({ line, name: this.name(line), busy: !!this.choice[line], reference: this.choice[line] }));
  }

  /** Gives what the Tap last said of line `n` (active, its channels and their labels). Why: its AMS-81 lights the pairs the stream has. */
  lineState(line: number): LineState | undefined {
    return this.st[line];
  }

  /** Gives the lines with a stream, for the pickers of the AMS-81s: [stream reference, name]. Why: the AMS-81 picks from the lines. */
  picks(): { reference: string; name: string; line: number }[] {
    return lines.filter((line) => this.choice[line]).map((line) => ({ reference: this.choice[line], name: this.name(line), line }));
  }

  /** Turns the transmitter of the fold-down on or off, named by the alias (s=), with what it carries in routed_from (i=). Why: each line with a stream sends its fold-down. */
  private transmit(line: number, on: boolean): void {
    const flow = receive8Fold(line);
    const body: Record<string, unknown> = { flow_id: flow, enabled: on, name: on ? this.name(line) : null };
    if (on) body.routed_from = { [flow]: [this.alias[line] ? `${this.alias[line]} (${this.received(line)})` : this.received(line)] };
    body.flow = ''; // The answer carries no transmitter: it is not read, and all of them are about 330 kilobytes (XTM (Ward-Beck XTM console)#42).
    this.post('/api/aes67', body).catch(() => {});
  }

  /** Receives the stream of line `n`, folds it (the AMS-81 of the slot in the Tap) and sends the fold-down. Why: a pick starts all three. */
  private start(line: number): void {
    this.startedAt[line] = Date.now();
    this.st[line] = { active: true, status: 'starting', reference: this.choice[line] };
    this.post('/api/receiver', this.host.body(receive8Slot(line), this.choice[line], this.name(line))).then((reply) => this.status(reply)).catch(() => {});
    this.transmit(line, true);
  }

  /** Stops the receiver and the transmitter of line `n`. Why: no pick stops all three. */
  private stop(line: number): void {
    this.st[line] = { active: false };
    this.post('/api/receiver', { slot: receive8Slot(line), stop: true }).then((reply) => this.status(reply)).catch(() => {});
    this.transmit(line, false);
  }

  /** Reads the reply of GET /api/receiver: the state of each line. A line with a stream that the Tap lost (a restart) starts again. Why: the router passes each reply. */
  status(reply: any): void {
    if (!reply || typeof reply !== 'object') return;
    lines.forEach((line) => {
      const slot = reply[receive8Slot(line)];
      if (slot === undefined) return; // a TAP without the RX-8's slots
      const point = slot.point;
      const reference = point?.ref == null ? undefined : point.kind === 'mxl' ? `mxl:${point.ref}` : String(point.ref);
      this.st[line] = { active: !!slot.active, reference, error: point?.error, hint: point?.hint, status: point?.status,
        channels: typeof point?.channel_count === 'number' ? point.channel_count : undefined, labels: Array.isArray(point?.channel_labels) ? point.channel_labels.map(String) : undefined };
      if (this.choice[line] && (!slot.active || reference !== this.choice[line]) && Date.now() - this.startedAt[line] > 10000) this.start(line);
    });
    this.render();
  }

  /** Fills the lists of the pickers (when the streams change) and the aliases (yellow; blank = not named yet). Why: the router calls it after each change. */
  render(): void {
    const element = this.element;
    if (!element) return; // no view yet: attach() draws it all
    const all = this.host.all();
    const key = JSON.stringify([all, this.choice]);
    const fresh = key !== this.key;
    this.key = key;
    lines.forEach((line) => {
      const st = this.st[line];
      element.querySelectorAll<HTMLSelectElement>(`[data-rx8-pick="${line}"]`).forEach((selector) => {
        if (fresh && document.activeElement !== selector) {
          selector.innerHTML = receiverPickerHtml(all, this.host.streams(), this.host.mxl(), this.choice[line], () => '');
          // an empty receiver shows its own name on its screen, not "Choose a stream" (user, 2026-12-13)
          selector.options[0].textContent = `RX-${line + 1}`;
          selector.value = this.choice[line];
        }
        selector.title = st.error ? `RX ${line + 1}: ${st.error}` : st.hint ? `RX ${line + 1}: ${st.hint}` : `RX ${line + 1}: the stream it receives`;
      });
      const ams = element.querySelector<HTMLButtonElement>(`[data-rx8-ams="${line}"]`);
      if (ams) {
        const lit = !!this.choice[line] && this.host.channels(this.choice[line]).includes(7);
        ams.classList.toggle('on', lit);
        ams.setAttribute('aria-pressed', String(lit));
        ams.disabled = !this.choice[line];
        ams.closest('.wr-rxl')?.classList.toggle('wr-rxl-live', !!this.choice[line] && st.active);
      }
      // A fault: the alias screen blinks the yellow alarm, with the message as its tooltip (the dot alarm rule).
      const al = element.querySelector(`[data-rx8-alias="${line}"]`);
      renderAlias(al, this.alias[line], this.choice[line] ? st.error : null);
      const channelElement = element.querySelector<HTMLButtonElement>(`[data-rx8-ch="${line}"]`);
      if (channelElement) {
        const on = this.choice[line] ? this.host.channels(this.choice[line]) : [];
        channelElement.textContent = on.length ? on.map((index) => String(index + 1)).join(' ') : '–';
        channelElement.classList.toggle('on', on.length > 0);
        channelElement.disabled = !this.choice[line];
      }
    });
  }
}
