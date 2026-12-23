/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * TX-8: eight AES67 transmitters of the Tap on one module, the partner of the RX-8 (rx8.ts).
 *
 * Why: Tap installs item 16 (Ward-Beck-Audio-Tap docs/INSTALL-PROFILES.md, XTM.WBSps.ca#49). The owner put it in this
 * repository beside the RX-8 (2026-12-11). Why a separate file: the TX-8 has its own state and its own calls to the Tap.
 *
 * - Each line is a red dot-matrix screen (the transmitter's name, two rows of 8 characters) with its latching key
 *   beside it.
 * - A transmitter that sends is green, screen and key (if it glows it goes). The state comes from GET /api/aes67,
 *   read each second while the module shows.
 * - A push on a line sends POST /api/aes67 {flow_id, enabled: !running}. The key waits (aria-busy) until the Tap
 *   answers.
 * - A fault shows on the line's screen as the yellow dot alarm: the profile refused the transmitter (409, or the
 *   transmitter's "refused by …" error), or the Tap did not answer the push.
 * - The first module has the first eight transmitters by id. More transmitters: a second TX-8, and so on (racks of
 *   ten). `banks` limits the number of modules (the Tap page's rack has one).
 *
 * Used by: src/views/data-stream-view.ts (OUTPUTS → TRANSMITTERS) and the Tap page rack (XTM.WBSps.ca#48), through
 * src/index.ts.
 */

import { setDotName, setDotAlarm, clearDotAlarm, fitDots, twoLines } from '../../src/views/xtm/lib/dot-name';
import { shownEvery } from '../../src/modules/visible-loop';
import { tapBase } from '../../src/core/tap-base';

/** The lines of one TX-8 module. Why: the module shows eight transmitters. */
export const TX8 = 8;
/** The width of a line's screen, in characters. Why: the same width as the RX-8 aliases. */
const NAME_COLUMNS = 8;
/** The time between two reads of GET /api/aes67, in milliseconds. Why: the lamps follow the Tap within 1 s (issue #49). */
const POLL_MILLISECONDS = 1000;
/** The rack group of the TX-8 modules (src/app/rack-ratio.ts data-rack-group). Why: their tab has the name TX-8. */
const GROUP = 'TX-8';

/**
 * The keys of each transmitter that the TX-8 reads, as asked of the Tap (`?fields=`, and `fields` in a POST body).
 *
 * Why: the whole GET /api/aes67 is about 330 kilobytes (the SDPs) and the TX-8 asks each second; these keys are about 16 kilobytes
 * (XTM (Ward-Beck XTM console)#42). A Tap without `fields` sends the whole answer, which still works.
 */
const TX8_FIELDS = 'flow_id,by_id,name,label,running,error';

/** One transmitter of GET /api/aes67 (only the fields the TX-8 reads). */
export interface Transmit8Flow { flow_id: string; by_id?: number; name?: string | null; label?: string; running?: boolean; error?: string | null }

/** The options of a TX-8 set. */
export interface Transmit8Options {
  /** The element whose show state starts and stops the poll. Default: the set's element (it must have a box). */
  shownBy?: Element;
  /** The maximum number of TX-8 modules. Default: as many as the transmitters need. */
  banks?: number;
}

/** Gives the name of a transmitter: its name, else its label, else its flow id. Why: the screen and the tooltip show it. */
export const transmit8Name = (flow: Transmit8Flow): string => (flow.name || flow.label || flow.flow_id).trim();

/**
 * Gives a name as the 16 characters of a two-row screen: whole words on each row where they fit, each row shortened
 * (fitDots) and not scrolled.
 *
 * Why: a still screen reads better than 120 scrolling names. setDotName (two rows, split by words) cuts it again at the
 * same space, because the first row already ends at the last space that fits.
 */
export function transmit8Screen(name: string): string {
  const [first, second] = twoLines(name.toUpperCase(), NAME_COLUMNS);
  return second ? `${fitDots(first, NAME_COLUMNS)} ${fitDots(second, NAME_COLUMNS)}` : fitDots(first, NAME_COLUMNS);
}

/**
 * Gives the alarm of a transmitter from its error in the status, or null.
 *
 * Why: the Tap writes "refused by profile …" on a transmitter that the install profile stopped
 * (apps/aes67/src/control.rs start_tx); any other error is a fault too.
 */
export function transmit8ErrorAlarm(flow: Transmit8Flow): string | null {
  const errorText = flow.error?.trim();
  if (!errorText) return null;
  return /^refused\b/i.test(errorText) ? `REFUSED: ${errorText.replace(/^refused\s*(by\s*)?/i, '')}` : `FAULT: ${errorText}`;
}

/** Gives the transmitters of a GET /api/aes67 answer in their Tap order (by_id). Why: line n of bank b is transmitter b × 8 + n. */
export function transmit8Order(reply: unknown): Transmit8Flow[] {
  const list = (reply as { transmitters?: unknown })?.transmitters;
  if (!Array.isArray(list)) return [];
  return list.filter((flow): flow is Transmit8Flow => !!flow && typeof flow.flow_id === 'string')
    .map((flow, index) => ({ t: flow, i: index })).sort((first, second) => (first.t.by_id ?? first.i + 1) - (second.t.by_id ?? second.i + 1)).map(({ t: flow }) => flow);
}

/** Gives the HTML (HyperText Markup Language) of TX-8 module `bank` (0 = transmitters 1 … 8). Why: Tx8 makes one for each bank of eight. */
export function transmit8Module(bank = 0): string {
  const first = bank * TX8;
  const group = bank ? '' : ` data-rack-group="${GROUP}" data-rack-group-name="${GROUP}"`;
  return `<section class="wbs-mod wr-tx8" data-tx8-bank="${bank}"${group} aria-label="TX-8: AES67 transmitters ${first + 1} to ${first + TX8}">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>TX-8</span></div>
    <div class="wbs-mod-grp"><div class="wbs-sels wbs-sels-dm wr-tx8-lines" role="group" aria-label="Transmitters ${first + 1} to ${first + TX8}">${[...Array(TX8).keys()].map((line) =>
      `<button type="button" class="wbs-sel wr-tx8-key" data-tx8-line="${first + line}" aria-pressed="false" disabled title="TX ${first + line + 1}: no transmitter"><span class="dm-name" data-tx8-name="${first + line}" style="--dm-cols:${NAME_COLUMNS}"></span></button>`).join('')}</div></div>
    <div class="wbs-mod-does">AES67 TX</div>
  </section>`;
}

/** The TX-8 modules of one element: the transmitters of the Tap, their lamps and keys. Why: the TRANSMITTERS view and the Tap page make one. */
export class Transmit8 {
  /** The transmitters of the last answer, in Tap order. */
  private flows: Transmit8Flow[] = [];
  /** The flows whose push waits for the Tap's answer. */
  private busy = new Set<string>();
  /** The alarm of a push that failed (409 or no answer), by flow. Cleared by the next accepted push of that flow. */
  private pushAlarm = new Map<string, string>();
  /** False while the Tap does not answer: no lamp is lit then (a lamp lit = known to send). */
  private live = false;
  /** Stops the poll. */
  private stop: () => void;

  /** Draws the first module, connects the keys and starts the poll while `opts.shownBy` (or `el`) shows. Why: the host makes one. */
  constructor(private element: HTMLElement, private options: Transmit8Options = {}) {
    this.grow(1);
    element.addEventListener('click', (domEvent) => {
      const button = (domEvent.target as HTMLElement).closest<HTMLButtonElement>('[data-tx8-line]');
      if (button && !button.disabled) this.press(+button.dataset.tx8Line!);
    });
    this.stop = shownEvery(options.shownBy ?? element, POLL_MILLISECONDS, () => this.poll());
  }

  /** Stops the poll. Why: a host that removes the modules calls it. */
  dispose(): void { this.stop(); }

  /** Makes sure that `banks` modules exist (never more than opts.banks). Why: more transmitters need another TX-8. */
  private grow(banks: number): void {
    const want = Math.max(1, Math.min(banks, this.options.banks ?? Infinity));
    for (let second = this.element.querySelectorAll('[data-tx8-bank]').length; second < want; second++) this.element.insertAdjacentHTML('beforeend', transmit8Module(second));
  }

  /** Reads GET /api/aes67 and draws it. A failed read unlights the lamps. Why: the lamps follow the Tap. */
  private poll(): void {
    fetch(`${tapBase()}/api/aes67?fields=${TX8_FIELDS}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((reply) => this.status(reply))
      .catch(() => { this.live = false; this.render(); });
  }

  /** Takes an answer of the Tap (GET, or the reply of a push): the transmitters and their state. Why: poll and press call it. */
  status(reply: unknown): void {
    const flows = transmit8Order(reply);
    if (!flows.length && !Array.isArray((reply as { transmitters?: unknown })?.transmitters)) return;
    this.flows = flows;
    this.live = true;
    this.grow(Math.ceil(flows.length / TX8));
    this.render();
  }

  /**
   * Turns transmitter `n` on or off: POST /api/aes67 {flow_id, enabled: !running}. The key waits for the answer. A
   * 409 (the install profile refuses it) or no answer shows the yellow alarm on its screen; the key stays as it was.
   *
   * Why: a key on this module is the transmitter's on / off switch.
   */
  private press(line: number): void {
    const flow = this.flows[line];
    if (!flow || this.busy.has(flow.flow_id)) return;
    const id = flow.flow_id;
    this.busy.add(id);
    this.render();
    fetch(`${tapBase()}/api/aes67`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ flow_id: id, enabled: !(this.live && flow.running), fields: TX8_FIELDS }) })
      .then(async (response) => {
        const reply = await response.json().catch(() => null);
        if (response.status === 409) { this.pushAlarm.set(id, `REFUSED: ${(reply as { refused?: string } | null)?.refused || 'the install profile'}`); return; }
        if (!response.ok) { this.pushAlarm.set(id, `NOT SENT: the TAP answered ${response.status}`); return; }
        this.pushAlarm.delete(id);
        this.status(reply);
      })
      .catch(() => { this.pushAlarm.set(id, 'NOT SENT: TAP did not answer'); })
      .finally(() => { this.busy.delete(id); this.render(); });
  }

  /** Draws each line: its name (red, green while it sends) or its alarm, its key lit while it sends. Only what changed is written. Why: status and press call it. */
  private render(): void {
    this.element.querySelectorAll<HTMLButtonElement>('[data-tx8-line]').forEach((second) => {
      const line = +second.dataset.tx8Line!;
      const flow = this.flows[line];
      const screen = second.querySelector('[data-tx8-name]');
      if (!flow) {
        clearDotAlarm(screen);
        setDotName(screen, '', NAME_COLUMNS, 'red', 2);
        second.disabled = true;
        second.setAttribute('aria-pressed', 'false');
        second.removeAttribute('aria-busy');
        return;
      }
      const alarm = this.pushAlarm.get(flow.flow_id) ?? transmit8ErrorAlarm(flow);
      const on = this.live && !!flow.running && !alarm;
      const name = transmit8Name(flow);
      second.disabled = false;
      if (second.getAttribute('aria-pressed') !== String(on)) second.setAttribute('aria-pressed', String(on));
      if (this.busy.has(flow.flow_id)) second.setAttribute('aria-busy', 'true'); else second.removeAttribute('aria-busy');
      const tip = `TX ${line + 1} ${name} (${flow.flow_id}): ${alarm ?? (on ? 'sends; push to stop' : 'off; push to send')}`;
      if (second.title !== tip) second.title = tip;
      if (alarm) { setDotAlarm(screen, alarm, NAME_COLUMNS); return; }
      clearDotAlarm(screen);
      setDotName(screen, transmit8Screen(name), NAME_COLUMNS, on ? 'green' : 'red', 2);
    });
  }
}

