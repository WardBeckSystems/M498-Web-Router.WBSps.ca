/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The receivers RX 1 … RX 16 (the receivers tab, two racks of eight) and the RX-8 (eight of them on one module, the
 * Tap's own page).
 *
 * Why: the user asked for it (user, 2026-12-06: "a module that is 8 receivers. slot 1. then each is a red drop down" …
 * "8 inputs, 8 ams that are in the back ground" … "when a receiver has a fold down I would like a stereo tx created of
 * its mix" … "r8 is just selectors and renamers. so receive name, then new alias"). Why a separate file: the RX-8
 * has its own state and API calls. web-router.ts makes it and passes it the replies of the Tap.
 *
 * - Each line has the red picker (the stream received, by its received name) and below it the yellow alias
 *   (8 characters, typed on the dot keyboard).
 * - A stream picked: the Tap receives it on its slot rx1 … rx8, folds it to stereo with the AMS-81 of that slot in
 *   the background (preset A, saved in the Tap), and sends the fold-down as its own stereo AES67 transmitter
 *   (.23 … .30). The alias names the transmitter (s=), and i= tells what it carries. No stream picked: all three stop.
 * - The alias is the name of the receiver everywhere: the pickers of the AMS-81s (which list the eight lines), the
 *   router, the transmitter.
 *
 * The receivers RX 1 … RX 16 (user, 2026-12-08: "I would like 2 racks of recievers", "16... so 8 and 8", "they should
 * have red drop down selectors, then a vu meter set then a AMS button"), a unit each (rxModules): the RX module (the red
 * picker, its yellow alias, the AMS-81 keys, the CH 8 key that puts the line on router CH 8, lit while it is there, one
 * line at a time) and its own AMS-81 (user, 2026-12-13: "the receivers should come in and hit an AMS8", "all of them",
 * "then a 2 mix is created of the multichannel"). The Tap receives sixteen (rx1 … rx16), each folded by its AMS-81 to
 * the 2-mix flow wbs-rx<n>-ams81 and sent (.23 … .30, .45 … .52).
 *
 * The module is the S482, the audio monitor (user, 2026-12-16: "rename RX1 to be the S482. this is the audio monitor
 * with 4 presets, each can be 8 inputs and it folds down to stereo"): the presets A-D each keep a stream of up to eight
 * channels with its faders, CH ONs and pans. RX 1 … RX 16 stay the names of the lines (the router, the Tap's slots).
 *
 * Since 2026-12-13 the receivers tab holds only these (user: "remove RX 1-16 and change receivers into receivers 1-8
 * and 9-16, kybosh the other RX"): the RX-8 module left it, so each RX-n carries the alias the RX-8 had; its CH key is
 * the CH 8 key. The RX-8 module stays for the Tap's own page (src/tap/rx8-host.ts). The saved picks and aliases keep
 * their keys (wr.rx8Choice, wr.rx8Alias).
 */

import { receiverPickerHtml, showMoreStreams, type ReceiverStream } from './receiver';
import { ams81Modules, AMS_PAIRS, AMS_PRESETS } from './ams81';
import { setDotName, setDotAlarm, clearDotAlarm } from '../../src/views/xtm/lib/dot-name';
import { openDotKeyboard } from '../../src/views/xtm/lib/dot-keyboard';

/** The lines of the RX-8 module. Why: the module shows eight lines. */
export const RX8 = 8;
/** The lines of the two receiver racks. Why: the Tap receives sixteen (rx1 … rx16). */
export const RX_LINES = 16;
/** Gives the slot of line `n` (0 …) in the Tap: rx<n+1>. Why: POST /api/receiver names the slot. */
export const rx8Slot = (n: number) => `rx${n + 1}`;
/** Gives the AMS-81 fold-down flow of line `n`: wbs-rx<n+1>-ams81. Why: the router and the transmitters take this flow. */
export const rx8Fold = (n: number) => `wbs-rx${n + 1}-ams81`;

/** The localStorage key of the streams of the lines. Why: the picks stay after a reload. */
const CHOICE_KEY = 'wr.rx8Choice';
/** The localStorage key of the aliases. Why: the names stay after a reload. */
const ALIAS_KEY = 'wr.rx8Alias';
/** The width of an alias: 8 characters of yellow dot matrix (the same as the inputs of the M498). Why: the alias screens and the keyboard use it. */
export const ALIAS_COLS = 8;
/** The indexes of all lines. Why: the state has one entry for each line. */
const lines = [...Array(RX_LINES).keys()];
/** The indexes of the lines of the RX-8 module. Why: the module draws these lines. */
const rx8Lines = [...Array(RX8).keys()];

/** Gives a yellow alias screen (`attr`: its data attribute, line `n`, `who`: for its labels). Why: the RX-8 and the M498 inputs use it. */
export function aliasHtml(attr: string, n: number, who: string): string {
  return `<span class="wr-rx8-alias dm-name" ${attr}="${n}" role="button" tabindex="0" aria-label="${who} alias" title="${who}: its name everywhere (click to type it)"></span>`;
}

/** Draws an alias screen: the name in yellow, or a fault as the yellow dot alarm (its message is the tooltip). Why: the RX-8 and the M498 inputs use it. */
export function renderAlias(el: Element | null, alias: string, error?: string | null): void {
  if (error) setDotAlarm(el, error, ALIAS_COLS);
  else { clearDotAlarm(el); setDotName(el, alias, ALIAS_COLS, 'yellow'); }
}

/** Opens the dot keyboard for a new alias (`others`: the names already given, offered as words). Why: a click on an alias screen calls it. */
export function askAlias(title: string, value: string, others: string[], done: (v: string) => void): void {
  openDotKeyboard({ title, value, max: ALIAS_COLS, words: others.filter(Boolean), done });
}

/** Gives the RX-8 module: a red picker and a yellow alias on each line. Why: the Tap's own page shows it (src/tap/rx8-host.ts). */
export function rx8Module(): string {
  return `<section class="wbs-mod wr-rx8" aria-label="RX-8: eight receivers, each folded to stereo and sent">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>RX-8</span></div>
    <div class="wr-rx8-lines">${rx8Lines.map((n) => `<div class="wr-rx8-line">
      <select class="wr-rx8-pick" data-rx8-pick="${n}" aria-label="RX ${n + 1} stream"><option value="">Choose a stream…</option></select>
      <div class="wr-rx8-row">${aliasHtml('data-rx8-alias', n, `RX ${n + 1}`)}<button type="button" class="wr-rx8-ch" data-rx8-ch="${n}" aria-label="RX ${n + 1}: the router channel that listens to it" title="RX ${n + 1} on the router: CH 8 (the AMS-81) or none">–</button></div>
    </div>`).join('')}</div>
  </section>`;
}

/**
 * Gives the receivers RX 1 … RX 16, each one 5-wide unit (`data-rack-units` 5: two to a rack of ten, kept together):
 * the RX module (the red picker, its yellow alias, the AMS-81's preset keys A-D and Lo/Ro, its pair keys, the CH 8 key)
 * and its own AMS-81 (four pair modules: a fader, a pan and CH ON per channel, the channel's meter beside its fader).
 * `data-rack-group-name` names the tabs by the receivers on them (rack-ratio.ts: RECEIVERS 1-2 …).
 *
 * Why: the user asked for two racks of receivers (2026-12-08), then for an AMS-81 on each (2026-12-13: "the receivers
 * should come in and hit an AMS8", "all of them", "then a 2 mix is created of the multichannel"). The 2-mix is the
 * Tap's flow wbs-rx<n>-ams81, what the router takes from the line. The micro POD-22 bars left the RX module: the
 * AMS-81's meters show the same channels (less is more).
 */
export function rxModules(): string {
  const keys = (n: number, vals: string[], cls: string, label: string) =>
    `<div class="wr-ams-btns wr-ams-top ${cls}" role="group" aria-label="RX ${n + 1} AMS-81 ${label}">${vals.map((v) => `<button type="button" class="wr-ams-btn${AMS_PRESETS.includes(v) ? ' wr-ams-preset' : ''}" data-ams-sel="${v === 'Lo/Ro' ? 'LoRo' : v}" aria-pressed="false"${AMS_PRESETS.includes(v) ? ` title="Preset ${v}: tap to recall, hold to store the stream, faders, CH ONs and pans"` : ''}><span>${v}</span></button>`).join('')}</div>`;
  return lines.map((n) => `<div class="wr-rx-unit" data-rack-units="5" data-rack-group="rx" data-rack-group-name="${n + 1}">
  <section class="wbs-mod wr-rxl" data-ams="${rx8Slot(n)}" aria-label="S482 audio monitor ${n + 1}: its stream, its name, four presets, its AMS-81">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>S482</span></div>
    <select class="wr-rx8-pick wr-rxl-pick" data-dm-cols="8" data-rx8-pick="${n}" aria-label="RX ${n + 1} stream"><option value="">RX-${n + 1}</option></select>
    ${aliasHtml('data-rx8-alias', n, `RX ${n + 1}`)}
    <canvas class="wr-rxl-eye" data-rx-eye="wbs-rx${n + 1}" width="320" height="320" role="img" aria-label="RX ${n + 1} audio flux capacitor" title="The audio flux capacitor: 1/2, 3/4, 5/6 and 7/8 a quarter turn apart, 15 s for each quadrant; 1/2 is at the top at each minute. Inside 1 3 5 7, outside 2 4 6 8"></canvas>
    <div class="wr-rxl-keys">${keys(n, [...AMS_PRESETS, 'Lo/Ro'], 'wr-rxl-presets', 'presets')}${keys(n, AMS_PAIRS, 'wr-ams-pairkeys', 'pairs')}</div>
    <button type="button" class="wbs-key wr-rxl-ams" data-rx8-ams="${n}" aria-pressed="false" title="RX ${n + 1} on router CH 8 (its 2-mix): POST /api/receiver {slot: network, …its stream}">CH 8</button>
    <div class="wbs-mod-does">AUDIO MONITOR ${n + 1}</div>
  </section>
  ${ams81Modules(rx8Slot(n), `RX ${n + 1}`, `wbs-rx${n + 1}`, true)}
</div>`).join('');
}

/** What the RX-8 needs from the router. Why: rx8.ts does not import web-router.ts. */
export interface Rx8Host {
  daemonUrl(): string;
  all(): ReceiverStream[];
  streams(): ReceiverStream[];
  mxl(): ReceiverStream[];
  /** Gives the body of POST /api/receiver for `ref` on `slot` (label = the name in the Tap). */
  body(slot: string, ref: string, label: string): Record<string, unknown>;
  /** Tells the router that the lines changed (names, streams), so that it draws what shows them. */
  changed(): void;
  /** Gives the receiver rows of the router (7 = CH 8) that listen to stream `ref`. */
  channels(ref: string): number[];
  /** Sets receiver row `idx` to stream `ref` ('' = off). */
  assign(idx: number, ref: string): void;
}

/** The state of one line from GET /api/receiver. Why: the alias screens show faults from it. */
interface LineState { active: boolean; ref?: string; error?: string | null; hint?: string | null; status?: string; channels?: number; labels?: string[] }

/** The state of the RX-8: the stream and the alias of each line, and what the Tap tells. Why: the router makes one in the receivers tab. */
export class Rx8 {
  private choice: string[] = Array(RX_LINES).fill('');
  private alias: string[] = Array(RX_LINES).fill('');
  private st: LineState[] = lines.map(() => ({ active: false }));
  private startedAt: number[] = Array(RX_LINES).fill(0);
  private key = '';

  /** Reads the saved picks and aliases and connects the pickers, the aliases and the keys of `el`. Why: web-router.ts makes it in mountReceivers. */
  constructor(private el: HTMLElement, private host: Rx8Host) {
    try {
      const c = JSON.parse(localStorage.getItem(CHOICE_KEY) || '[]');
      const a = JSON.parse(localStorage.getItem(ALIAS_KEY) || '[]');
      lines.forEach((n) => { if (typeof c[n] === 'string') this.choice[n] = c[n]; if (typeof a[n] === 'string') this.alias[n] = a[n]; });
    } catch { /* ignore */ }
    el.addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.dataset?.rx8Pick === undefined) return;
      const n = +t.dataset.rx8Pick;
      if (t.value === '__more') { showMoreStreams(t, this.choice[n], () => { this.key = ''; this.render(); }); return; }
      if (t.value === '__ip' || t.value === '__sdp') {
        // By hand: one line of text (address : port, or an SDP), as the large receivers took it.
        const v = prompt(t.value === '__ip' ? 'Address : port (e.g. 239.1.2.3:5004/8ch/L24)' : 'Paste the SDP', '')?.trim();
        if (!v) { t.value = this.choice[n]; return; }
        this.choice[n] = v;
      } else this.choice[n] = t.value;
      this.save();
      this.key = '';
      if (this.choice[n]) this.start(n); else this.stop(n);
      this.render();
      this.host.changed();
    });
    const rename = (e: Event) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-rx8-alias]');
      if (!a) return;
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      const n = +a.dataset.rx8Alias!;
      askAlias(`RX ${n + 1}`, this.alias[n], this.alias, (v) => {
        this.alias[n] = v;
        this.save();
        this.tx(n, !!this.choice[n]);
        this.render();
        this.host.changed();
      });
    };
    // The CH key beside the alias: CH 8 takes this line (the AMS-81), or none.
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rx8-ch]');
      if (!b) return;
      const n = +b.dataset.rx8Ch!, ref = this.choice[n];
      if (!ref) return;
      const on = this.host.channels(ref);
      const next = on.includes(7) ? -1 : 7; // CH 8 only: CH 9 (MoIP) left the router (2026-12-08).
      for (const idx of on) this.host.assign(idx, '');
      if (next > 0) this.host.assign(next, ref);
      this.host.changed();
    });
    // The AMS key of a receiver: its line on CH 8 (the AMS-81 and its faders); a second push turns it off. CH 8 takes
    // one stream, so one key is lit.
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rx8-ams]');
      if (!b) return;
      const ref = this.choice[+b.dataset.rx8Ams!];
      if (!ref) return;
      const on = this.host.channels(ref).includes(7);
      this.host.assign(7, on ? '' : ref);
      this.host.changed();
    });
    el.addEventListener('click', rename);
    el.addEventListener('keydown', rename);
  }

  /** Keeps the picks and the aliases in this browser. Why: they stay after a reload. */
  private save(): void {
    try { localStorage.setItem(CHOICE_KEY, JSON.stringify(this.choice)); localStorage.setItem(ALIAS_KEY, JSON.stringify(this.alias)); } catch { /* ignore */ }
  }

  /** Sends a POST to the Tap and gives its JSON reply. Why: the start, the stop and the transmitter use it. */
  private post(path: string, body: Record<string, unknown>): Promise<any> {
    return fetch(`${this.host.daemonUrl()}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => (r.ok ? r.json() : Promise.reject()));
  }

  /** Gives the received name of the stream of line `n` (the announced session, the MXL flow, what was typed). Why: a line without an alias shows it. */
  private received(n: number): string {
    const ref = this.choice[n];
    return this.host.all().find((s) => s.id === ref)?.name ?? (ref.startsWith('mxl:') ? ref.slice(4) : ref.startsWith('v=') ? /^s=(.*)$/m.exec(ref)?.[1]?.trim() || 'custom SDP' : ref.split('/')[0]);
  }

  /** Gives the name of line `n`: its alias, else what it receives. Why: the router and the pickers show it. */
  name(n: number): string {
    return this.alias[n] || (this.choice[n] ? this.received(n) : `RX ${n + 1}`);
  }

  /** Gives the alias of the line that receives `ref` ('' when none). Why: the router names that stream by it. */
  aliasOf(ref: string): string {
    const n = lines.find((k) => this.choice[k] && this.choice[k] === ref && this.alias[k]);
    return n === undefined ? '' : this.alias[n];
  }

  /** Makes line `n` receive `ref` (a router input picked a stream: the RX-8 line below it takes it). Why: the M498 pickers call it. */
  assign(n: number, ref: string): void {
    if (this.choice[n] === ref) return;
    this.choice[n] = ref;
    this.save();
    this.key = '';
    if (ref) this.start(n); else this.stop(n);
    this.render();
    this.host.changed();
  }

  /** Gives each line: its name and if it receives. Why: the RX key of DISCOVERY lists them. */
  lines(): { n: number; name: string; busy: boolean; ref: string }[] {
    return lines.map((n) => ({ n, name: this.name(n), busy: !!this.choice[n], ref: this.choice[n] }));
  }

  /** Gives what the Tap last said of line `n` (active, its channels and their labels). Why: its AMS-81 lights the pairs the stream has. */
  lineState(n: number): LineState | undefined {
    return this.st[n];
  }

  /** Gives the lines with a stream, for the pickers of the AMS-81s: [stream ref, name]. Why: the AMS-81 picks from the lines. */
  picks(): { ref: string; name: string; n: number }[] {
    return lines.filter((n) => this.choice[n]).map((n) => ({ ref: this.choice[n], name: this.name(n), n }));
  }

  /** Turns the transmitter of the fold-down on or off, named by the alias (s=), with what it carries in routed_from (i=). Why: each line with a stream sends its fold-down. */
  private tx(n: number, on: boolean): void {
    const flow = rx8Fold(n);
    const body: Record<string, unknown> = { flow_id: flow, enabled: on, name: on ? this.name(n) : null };
    if (on) body.routed_from = { [flow]: [this.alias[n] ? `${this.alias[n]} (${this.received(n)})` : this.received(n)] };
    body.flow = ''; // The answer carries no transmitter: it is not read, and all of them are about 330 kB (XTM#42).
    this.post('/api/aes67', body).catch(() => {});
  }

  /** Receives the stream of line `n`, folds it (the AMS-81 of the slot in the Tap) and sends the fold-down. Why: a pick starts all three. */
  private start(n: number): void {
    this.startedAt[n] = Date.now();
    this.st[n] = { active: true, status: 'starting', ref: this.choice[n] };
    this.post('/api/receiver', this.host.body(rx8Slot(n), this.choice[n], this.name(n))).then((d) => this.status(d)).catch(() => {});
    this.tx(n, true);
  }

  /** Stops the receiver and the transmitter of line `n`. Why: no pick stops all three. */
  private stop(n: number): void {
    this.st[n] = { active: false };
    this.post('/api/receiver', { slot: rx8Slot(n), stop: true }).then((d) => this.status(d)).catch(() => {});
    this.tx(n, false);
  }

  /** Reads the reply of GET /api/receiver: the state of each line. A line with a stream that the Tap lost (a restart) starts again. Why: the router passes each reply. */
  status(d: any): void {
    if (!d || typeof d !== 'object') return;
    lines.forEach((n) => {
      const s = d[rx8Slot(n)];
      if (s === undefined) return; // a TAP without the RX-8's slots
      const pt = s.point;
      const ref = pt?.ref == null ? undefined : pt.kind === 'mxl' ? `mxl:${pt.ref}` : String(pt.ref);
      this.st[n] = { active: !!s.active, ref, error: pt?.error, hint: pt?.hint, status: pt?.status,
        channels: typeof pt?.channel_count === 'number' ? pt.channel_count : undefined, labels: Array.isArray(pt?.channel_labels) ? pt.channel_labels.map(String) : undefined };
      if (this.choice[n] && (!s.active || ref !== this.choice[n]) && Date.now() - this.startedAt[n] > 10000) this.start(n);
    });
    this.render();
  }

  /** Fills the lists of the pickers (when the streams change) and the aliases (yellow; blank = not named yet). Why: the router calls it after each change. */
  render(): void {
    const all = this.host.all();
    const key = JSON.stringify([all, this.choice]);
    const fresh = key !== this.key;
    this.key = key;
    lines.forEach((n) => {
      const st = this.st[n];
      this.el.querySelectorAll<HTMLSelectElement>(`[data-rx8-pick="${n}"]`).forEach((sel) => {
        if (fresh && document.activeElement !== sel) {
          sel.innerHTML = receiverPickerHtml(all, this.host.streams(), this.host.mxl(), this.choice[n], () => '');
          // an empty receiver shows its own name on its screen, not "Choose a stream" (user, 2026-12-13)
          sel.options[0].textContent = `RX-${n + 1}`;
          sel.value = this.choice[n];
        }
        sel.title = st.error ? `RX ${n + 1}: ${st.error}` : st.hint ? `RX ${n + 1}: ${st.hint}` : `RX ${n + 1}: the stream it receives`;
      });
      const ams = this.el.querySelector<HTMLButtonElement>(`[data-rx8-ams="${n}"]`);
      if (ams) {
        const lit = !!this.choice[n] && this.host.channels(this.choice[n]).includes(7);
        ams.classList.toggle('on', lit);
        ams.setAttribute('aria-pressed', String(lit));
        ams.disabled = !this.choice[n];
        ams.closest('.wr-rxl')?.classList.toggle('wr-rxl-live', !!this.choice[n] && st.active);
      }
      // A fault: the alias screen blinks the yellow alarm, with the message as its tooltip (the dot alarm rule).
      const al = this.el.querySelector(`[data-rx8-alias="${n}"]`);
      renderAlias(al, this.alias[n], this.choice[n] ? st.error : null);
      const ch = this.el.querySelector<HTMLButtonElement>(`[data-rx8-ch="${n}"]`);
      if (ch) {
        const on = this.choice[n] ? this.host.channels(this.choice[n]) : [];
        ch.textContent = on.length ? on.map((i) => String(i + 1)).join(' ') : '–';
        ch.classList.toggle('on', on.length > 0);
        ch.disabled = !this.choice[n];
      }
    });
  }
}
