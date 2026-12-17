/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The Profile face: the install profile of the Tap (listen, local, full, lab), its gates and the Tap's version, from
 * GET /api/profile and GET /api/version.
 *
 * Why: Tap installs item 17 (Ward-Beck-Audio-Tap docs/INSTALL-PROFILES.md §3, XTM.WBSps.ca#50). Why a separate file:
 * the face has its own state, its own reads and its own keys.
 * - The red dot-matrix screen shows the profile name (row 1) and the Tap's version (row 2).
 * - Lamps from the profile's gates: RECEIVE, TRANSMIT, ANNOUNCE (green: allowed), LOOPBACK (yellow: the Tap answers
 *   only this machine), and TEST MODE (green: the test transmitters can go on the wire).
 * - A latching key for each profile; the key of the profile in use is lit. A push sends POST /api/profile {profile}.
 *   The Tap takes it only from this machine (loopback). A refusal or no answer shows the yellow dot alarm. An answer
 *   with restart_needed shows RESTART TAP until the Tap restarts or the next push.
 * - The face reads the Tap each 5 s, only while it shows (lazy off screen).
 * - The Tap's version and the VERSION alarm come from src/core/tap-version.ts (one read of GET /api/version for the
 *   whole page). VERSION: this XTM and the XTM that the Tap serves are not the same build; both versions are in the
 *   tooltip only (Ward-Beck-Audio-Tap#4).
 * - The model number is M498, the number of the Web Router repo; the name at the foot tells its faces apart (XTM #167).
 *
 * Used by: src/app/tap-faces.ts (SETTINGS) and the Tap page rack (XTM.WBSps.ca#48), through src/index.ts.
 */

import { setDotName, setDotAlarm, clearDotAlarm } from '../../src/views/xtm/lib/dot-name';
import { shownEvery } from '../../src/modules/visible-loop';
import { tapBase } from '../../src/core/tap-base';
import { onTapVersion } from '../../src/core/tap-version';

/** The width of the screen, in characters. Why: LISTEN and 26.12.12 fit in 8. */
const COLS = 8;
/** The time between two reads, in ms. Why: the profile changes only by a push or a restart of the Tap. */
const POLL_MS = 5000;
/** The profiles of the Tap, in the order of their keys (wbs_common::profile). */
export const PROFILES = ['listen', 'local', 'full', 'lab'] as const;

/** The lamps of the face, in their order on the panel. */
export const PROFILE_LAMPS = ['receive', 'transmit', 'announce', 'loopback', 'test'] as const;
/** One lamp of the face. */
export type ProfileLamp = typeof PROFILE_LAMPS[number];
/** The legend of each lamp. */
const LEGEND: Record<ProfileLamp, string> = { receive: 'RECEIVE', transmit: 'TRANSMIT', announce: 'ANNOUNCE', loopback: 'LOOPBACK', test: 'TEST MODE' };
/** The colour of each lamp when it is lit. Why: green = it goes; yellow = a limit (the Tap answers this machine only). */
const INK: Record<ProfileLamp, 'green' | 'yellow'> = { receive: 'green', transmit: 'green', announce: 'green', loopback: 'yellow', test: 'green' };
/** The tooltip of each lamp when it is lit and when it is out. */
const TIP: Record<ProfileLamp, [string, string]> = {
  receive: ['RECEIVE: the Tap joins streams from the network', 'RECEIVE off: the profile stops the receivers'],
  transmit: ['TRANSMIT: the Tap can send streams to the network', 'TRANSMIT off: the profile stops the transmitters'],
  announce: ['ANNOUNCE: the Tap announces its streams (SAP, mDNS, NMOS)', 'ANNOUNCE off: the Tap announces nothing'],
  loopback: ['LOOPBACK: the Tap answers only this machine', 'The Tap answers the network'],
  test: ['TEST MODE on: the test transmitters can go on the wire', 'TEST MODE off: the Tap holds the test transmitters'],
};

/** The answer of GET /api/profile (only the fields that the face reads). */
export interface ProfileStatus {
  profile?: string;
  source?: string;
  gates?: { receive?: boolean; transmit?: boolean; announce?: boolean; loopback_only?: boolean };
  test_mode?: boolean;
  profiles?: string[];
}

/** What the face shows for one state. */
export interface ProfileView {
  /** The text of the screen (two rows of 8), when there is no alarm. */
  screen: string;
  lamps: Record<ProfileLamp, boolean>;
  /** The profile whose key is lit, or null. */
  key: string | null;
}

/**
 * Gives what the face shows for an answer of GET /api/profile and the Tap's version (null: no Tap).
 *
 * Why: one pure function holds the rules; the face draws its result and the test (test/check-tap-faces.mjs) checks it.
 */
export function profileView(p: ProfileStatus | null, version = ''): ProfileView {
  if (!p || typeof p.profile !== 'string') {
    return { screen: 'NO TAP', lamps: { receive: false, transmit: false, announce: false, loopback: false, test: false }, key: null };
  }
  const g = p.gates ?? {};
  const name = p.profile.toUpperCase().slice(0, COLS);
  return {
    screen: version ? `${name} ${version.slice(0, COLS)}` : name,
    lamps: { receive: !!g.receive, transmit: !!g.transmit, announce: !!g.announce, loopback: !!g.loopback_only, test: p.test_mode === true },
    key: p.profile,
  };
}

/** Gives the HTML of the Profile face. Why: ProfileFace draws it; the Tap page can draw it too. */
export function profileFace(): string {
  return `<section class="wbs-mod wr-tapface wr-profile" aria-label="Install profile">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M498</span></div>
    <div class="wr-tapface-screen"><span class="dm-name" data-profile-screen style="--dm-cols:${COLS}"></span></div>
    <div class="wbs-mod-grp wr-tapface-lamps">${PROFILE_LAMPS.map((k) =>
      `<span class="wr-tapface-lamp" data-profile-lamp="${k}" data-ink="${INK[k]}"><i></i><b>${LEGEND[k]}</b></span>`).join('')}</div>
    <div class="wbs-mod-grp"><div class="wbs-keys wr-tapface-keys" style="--wbs-keys:2" role="group" aria-label="Install profile">${PROFILES.map((p) =>
      `<button type="button" class="wbs-key" data-profile-key="${p}" aria-pressed="false" disabled title="NO TAP">${p.toUpperCase()}</button>`).join('')}</div></div>
    <div class="wbs-mod-does">PROFILE</div>
  </section>`;
}

/** The Profile face in one element. Why: SETTINGS and the Tap page make one. */
export class ProfileFace {
  /** The last answer of GET /api/profile, or null while the Tap does not answer. */
  private state: ProfileStatus | null = null;
  /** The Tap's version (GET /api/version, from src/core/tap-version.ts). */
  private version = '';
  /** The VERSION alarm (this XTM and the Tap's site are not the same build), or null. */
  private versionAlarm: string | null = null;
  /** The profile whose push waits for the Tap, or null. */
  private busy: string | null = null;
  /** The alarm of the last push (refused, no answer, restart needed), or null. */
  private alarm: string | null = null;
  /** Stops the poll. */
  private stop: () => void;

  /** Draws the face into `el`, connects the keys and starts the poll while the face shows. Why: the host makes one. */
  constructor(private el: HTMLElement) {
    el.insertAdjacentHTML('beforeend', profileFace());
    const face = el.lastElementChild as HTMLElement;
    face.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-profile-key]');
      if (b && !b.disabled) void this.press(b.dataset.profileKey!);
    });
    this.render();
    const poll = shownEvery(face, POLL_MS, () => void this.poll());
    const off = onTapVersion((s) => { this.version = s?.tap ?? ''; this.versionAlarm = s?.alarm ?? null; this.render(); });
    this.stop = () => { poll(); off(); };
  }

  /** Stops the poll and the version listener. Why: a host that removes the face calls it. */
  dispose(): void { this.stop(); }

  /** Reads GET /api/profile and draws it. Why: the lamps follow the Tap. */
  private async poll(): Promise<void> {
    try {
      const r = await fetch(`${tapBase()}/api/profile`, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      this.state = await r.json();
    } catch {
      // No Tap (it stops, or it restarts): a restart clears RESTART TAP. tap-version.ts reads the version again when the Tap comes back.
      this.state = null;
      if (this.alarm?.startsWith('RESTART')) this.alarm = null;
    }
    this.render();
  }

  /**
   * Sends POST /api/profile {profile}. A refusal (403 from another machine, 400) or no answer shows the alarm; the
   * keys stay as they were.
   *
   * Why: a key on this face switches the install profile (docs/INSTALL-PROFILES.md: "Tap page, XTM SETTINGS").
   */
  private async press(p: string): Promise<void> {
    if (this.busy || p === this.state?.profile) return;
    this.busy = p;
    this.render();
    try {
      const r = await fetch(`${tapBase()}/api/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: p }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) this.alarm = `REFUSED: ${d?.error || d?.refused || `the Tap answered ${r.status}`}`;
      else {
        if (d && typeof d.profile === 'string') this.state = d;
        this.alarm = d?.restart_needed ? 'RESTART TAP: the bind address or the firewall follows the new profile at the next start of the Tap' : null;
      }
    } catch {
      this.alarm = 'NOT SENT: TAP did not answer';
    }
    this.busy = null;
    this.render();
  }

  /** Draws the screen (or its alarm), the lamps and the keys. Only what changed is written. Why: poll and press call it. */
  private render(): void {
    const v = profileView(this.state, this.version);
    const screen = this.el.querySelector('[data-profile-screen]');
    // The alarm of a push first (the user just pressed a key), then VERSION (only while the Tap answers).
    const alarm = this.alarm ?? (this.state ? this.versionAlarm : null);
    if (alarm) setDotAlarm(screen, alarm, COLS);
    else { clearDotAlarm(screen); setDotName(screen, v.screen, COLS, 'red', 2); }
    if (screen && this.state && !alarm) (screen as HTMLElement).title = `Install profile ${this.state.profile} (from ${this.state.source ?? 'tap.json'}), Tap ${this.version || 'version unknown'}`;
    for (const k of PROFILE_LAMPS) {
      const l = this.el.querySelector<HTMLElement>(`[data-profile-lamp="${k}"]`);
      if (!l) continue;
      l.classList.toggle('on', v.lamps[k]);
      const tip = this.state ? TIP[k][v.lamps[k] ? 0 : 1] : 'NO TAP';
      if (l.title !== tip) l.title = tip;
    }
    this.el.querySelectorAll<HTMLButtonElement>('[data-profile-key]').forEach((b) => {
      const p = b.dataset.profileKey!;
      const on = v.key === p;
      b.disabled = !this.state;
      b.classList.toggle('active', on);
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
      if (this.busy === p) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
      const tip = !this.state ? 'NO TAP' : on ? `${p.toUpperCase()}: the profile in use` : `Push to switch the Tap to the ${p} profile (from this machine only)`;
      if (b.title !== tip) b.title = tip;
    });
  }
}
