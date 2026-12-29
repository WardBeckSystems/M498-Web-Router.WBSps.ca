/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The streams a receiver can listen to and their picker (the receiver lines, rx8.ts, and the router's channel 8, web-router.ts).
 * The channel 8 receiver's own module (its AMS-81 presets, eye and pair keys) left the receivers tab on 2026-12-13 (user:
 * `kybosh the other RX`).
 *
 * Why a separate file: the picker of a receiver is one job, used by the router and the receiver lines.
 */

/**
 * A stream that a receiver can listen to: an announced AES67 session (id = session name, `addr` = multicast) or an MXL (Media eXchange Layer)
 * audio flow of any domain (id = `mxl:<flow_id>`, `addr` = the domain, age / active from the Tap).
 *
 * Why: the pickers, the RX-8 and the router list the same streams.
 */
import { escapeMarkup } from '../../src/core/escape-markup';
export interface ReceiverStream { id: string; name: string; address: string; mxl?: boolean; age?: string; idle?: boolean }

/**
 * The MXL flows that go around the receivers: no receiver line (nor the router's channel 8 / MoIP receiver) lists them.
 *
 * Why: the owner's decision on XTM.WBSps.ca#148 (2026-12-14): the M419 Cinema Processor's 7.2.4 (wbs-cinema-out, 13
 * channels) goes around the receiver lines, not through a 13-channel AMS-81 (an AMS-81 has 8 strips: the heights and LFE2
 * would drop). It leaves whole on its own AES67 transmitter, a DA or the MXL flow. The Tap refuses it too
 * (wbs-receivers AROUND_RECEIVERS).
 */
export const AROUND_RECEIVERS: ReadonlySet<string> = new Set(['wbs-cinema-out']);

/** Gives the age of a writer in short form: 45s · 29m · 12h · 3d. Why: the picker shows the age of each MXL flow. */
export const shortAge = (seconds: number): string =>
  seconds < 60 ? `${Math.floor(seconds)}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : seconds < 86400 ? `${Math.floor(seconds / 3600)}h` : `${Math.floor(seconds / 86400)}d`;

/**
 * True: each picker lists the MXL flows at once, after the AES67 / SAP (Session Announcement Protocol) sessions.
 *
 * Why: the XTM (Ward-Beck XTM console) opens a long list of flows as the POOL MANAGER, in groups (user, 2026-12-14: "these should use the pool
 * manager as well"). Before, they stood behind "More…" so that they did not hide the sessions (audit 2026-12-10).
 */
let mxlShown = true;
/** Tells if the pickers list the MXL flows. Why: the router and the RX-8 fill their pickers to match. */
export const mxlListed = (): boolean => mxlShown;

/**
 * "More…" picked on `sel`: from now on, each picker lists the MXL flows (`redraw` fills them). `sel` goes back to `back`
 * and opens again where the browser allows it.
 *
 * Why: the user asked for more streams and must see them at once.
 */
export function showMoreStreams(picker: HTMLSelectElement, back: string, redraw: () => void): void {
  mxlShown = true;
  picker.blur();
  redraw();
  picker.value = back;
  picker.focus();
  try { (picker as HTMLSelectElement & { showPicker?: () => void }).showPicker?.(); } catch { /* no gesture left: the next click opens it */ }
}

/**
 * Gives the picker of a receiver: the announced AES67 / SAP streams first, below their heading; the MXL flows by domain
 * behind "More…" (not the flows that go around the receivers, AROUND_RECEIVERS); the current stream when it is not heard; by
 * hand.
 *
 * Why: the receivers and the RX-8 lines use the same picker.
 */
export function receiverPickerHtml(all: ReceiverStream[], streams: ReceiverStream[], mxl: ReceiverStream[], currentId: string, marks: (id: string) => string): string {
  mxl = mxl.filter((stream) => !AROUND_RECEIVERS.has(stream.id.slice(4)));
  const currentStream = all.find((stream) => stream.id === currentId);
  const known = !!currentStream;
  // a carriage return as a reference: the parser would drop it, and a pasted SDP (Session Description Protocol) pick would not match its option
  const escapeHtml = (text: string) => escapeMarkup(text).replace(/\r/g, '&#13;');
  const optionHtml = (stream: ReceiverStream) => {
    const routeMarks = marks(stream.id);
    const classes = [stream.idle ? 'wr-rx-idle' : '', routeMarks.includes('METER') ? 'wr-rx-meter' : routeMarks ? 'wr-rx-routed' : ''].filter(Boolean).join(' ');
    const tip = stream.mxl ? `${stream.id.slice(4)} · ${stream.address}${stream.age ? ` · writing ${stream.age}` : ''}${stream.idle ? ' · writer stopped' : ''}` : stream.address;
    return `<option value="${escapeHtml(stream.id)}"${classes ? ` class="${classes}"` : ''} title="${escapeHtml(tip)}">${escapeHtml([stream.name, stream.age, routeMarks].filter(Boolean).join(' · '))}</option>`;
  };
  const mxlDomains = [...new Set(mxl.map((stream) => stream.address))];
  const custom = (streamId: string) => (streamId.startsWith('mxl:') ? `${streamId.slice(4)} (no MXL writer)` : streamId.startsWith('v=') ? `Custom SDP (${/^s=(.*)$/m.exec(streamId)?.[1]?.trim() || 'pasted'})` : /^\d+\.\d+\.\d+\.\d+:\d+/.test(streamId) ? streamId.replace(/\//g, ' · ') : `${streamId} (not heard)`);
  return `<option value="">${all.length ? 'Choose a stream…' : 'No streams announced'}</option>`
    + (currentId && !known ? `<option value="${escapeHtml(currentId)}">${escapeHtml(custom(currentId))}</option>` : '')
    + (currentStream?.mxl && !mxlShown ? optionHtml(currentStream) : '')
    + (streams.length ? `<optgroup label="AES67 / SAP">${streams.map((stream) => optionHtml(stream)).join('')}</optgroup>` : '')
    + (mxlShown ? mxlDomains.map((domain) => `<optgroup label="MXL · ${escapeHtml(domain)}">${mxl.filter((stream) => stream.address === domain).map((stream) => optionHtml(stream)).join('')}</optgroup>`).join('')
      : mxl.length ? `<option value="__more">More: ${mxl.length} MXL flows…</option>` : '')
    + `<option value="__ip">Address : port…</option><option value="__sdp">Paste an SDP…</option>`;
}
