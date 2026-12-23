/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The sound-server face: the state of the sound server that the Tap uses (PipeWire's PulseAudio, or the system's
 * audio), from GET /api/sound.
 *
 * Why: Tap installs item 17 (Ward-Beck-Audio-Tap docs/INSTALL-PROFILES.md, XTM.WBSps.ca#50). Why a separate file:
 * the face has its own state and its own read of the Tap.
 * - The red dot-matrix screen shows the clients of the server, for example CLIENTS 23/64.
 * - Lamps: CONNECTED (green: the Tap has a connection), NEAR LIMIT (yellow: almost all clients are used), OTHER TAPS
 *   (yellow: other Tap processes still run; the count is in the tooltip).
 * - A fault (ok false) shows on the screen as the yellow dot alarm NO SOUND. The face shows state only: the fix
 *   commands stay in the runtime prompt (src/app/no-sound.ts).
 * - The state comes from src/core/sound-status.ts, the same read as the prompt (one request each 5 s). The face
 *   listens only while it shows.
 * - The model number is M498, the number of the Web Router repository; the name at the foot tells its faces apart (XTM (Ward-Beck XTM console) #167).
 *
 * Used by: src/app/tap-faces.ts (SETTINGS) and the Tap page rack (XTM.WBSps.ca#48), through src/index.ts.
 */

import { setDotName, setDotAlarm, clearDotAlarm } from '../../src/views/xtm/lib/dot-name';
import { onShown } from '../../src/modules/visible-loop';
import { onSoundStatus, type SoundStatus } from '../../src/core/sound-status';

/** The width of the screen, in characters. Why: two rows of 8 hold CLIENTS and 23/64. */
const COLUMNS = 8;

/** The lamps of the face, in their order on the panel. */
export const SOUND_LAMPS = ['connected', 'near', 'others'] as const;
/** One lamp of the face. */
export type SoundLamp = typeof SOUND_LAMPS[number];
/** The legend of each lamp. */
const LEGEND: Record<SoundLamp, string> = { connected: 'CONNECTED', near: 'NEAR LIMIT', others: 'OTHER TAPS' };
/** The colour of each lamp when it is lit. Why: green = it goes; yellow = a warning. */
const INK: Record<SoundLamp, 'green' | 'yellow'> = { connected: 'green', near: 'yellow', others: 'yellow' };

/** What the face shows for one state. */
export interface SoundView {
  /** The text of the screen (two rows of 8), when there is no alarm. */
  screen: string;
  /** The alarm on the screen, or null. */
  alarm: string | null;
  lamps: Record<SoundLamp, boolean>;
  /** The tooltip of each lamp. */
  tips: Record<SoundLamp, string>;
}

/**
 * Gives what the face shows for a state of GET /api/sound (null: no Tap, or a Tap without /api/sound).
 *
 * Why: one pure function holds the rules; the face draws its result and the test (test/check-tap-faces.mjs) checks it.
 */
export function soundView(status: SoundStatus | null): SoundView {
  if (!status) {
    const tips = { connected: 'NO TAP', near: 'NO TAP', others: 'NO TAP' };
    return { screen: 'NO TAP', alarm: null, lamps: { connected: false, near: false, others: false }, tips };
  }
  const others = Array.isArray(status.other_taps) ? status.other_taps.length : 0;
  const used = status.clients != null && status.max_clients ? `${status.clients}/${status.max_clients}` : '--';
  const lamps = { connected: !!status.connected, near: !!status.near_limit, others: others > 0 };
  const tips = {
    connected: status.connected ? 'CONNECTED: the Tap has a connection to the sound server' : 'NOT CONNECTED: the sound server refuses the Tap, or it does not run',
    near: `${used} clients of the sound server${status.near_limit ? ': almost full' : ''}`,
    others: others ? `${others} other Tap process${others === 1 ? '' : 'es'} still run${others === 1 ? 's' : ''} and use clients` : 'No other Tap process runs',
  };
  const alarm = status.ok ? null : `NO SOUND: ${status.fix?.why || (status.connected ? 'the sound server is almost full' : 'the Tap cannot connect to the sound server')}`;
  return { screen: `CLIENTS ${used}`, alarm, lamps, tips };
}

/** Gives the HTML (HyperText Markup Language) of the sound-server face. Why: SoundFace draws it; the Tap page can draw it too. */
export function soundFace(): string {
  return `<section class="wbs-mod wr-tapface wr-sound" aria-label="Sound server">
    <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M498</span></div>
    <div class="wr-tapface-screen"><span class="dm-name" data-sound-screen style="--dm-cols:${COLUMNS}"></span></div>
    <div class="wbs-mod-grp wr-tapface-lamps">${SOUND_LAMPS.map((lamp) =>
      `<span class="wr-tapface-lamp" data-sound-lamp="${lamp}" data-ink="${INK[lamp]}"><i></i><b>${LEGEND[lamp]}</b></span>`).join('')}</div>
    <div class="wbs-mod-does">SOUND SERVER</div>
  </section>`;
}

/** The sound-server face in one element. Why: SETTINGS and the Tap page make one. */
export class SoundFace {
  /** Stops the show watch and the listener. */
  private stop: () => void;
  /** Removes the listener of the state, or null while the face does not show. */
  private off: (() => void) | null = null;

  /** Draws the face into `el` and listens to the state while the face shows. Why: the host makes one. */
  constructor(private element: HTMLElement) {
    element.insertAdjacentHTML('beforeend', soundFace());
    const face = element.lastElementChild as HTMLElement;
    this.draw(soundView(null));
    const watch = onShown(face, (on) => {
      if (on && !this.off) this.off = onSoundStatus((status) => this.draw(soundView(status)));
      if (!on && this.off) { this.off(); this.off = null; }
    });
    this.stop = () => { watch(); this.off?.(); this.off = null; };
  }

  /** Stops the listener. Why: a host that removes the face calls it. */
  dispose(): void { this.stop(); }

  /** Draws one view: the screen or its alarm, and the lamps. Only what changed is written. Why: each state calls it. */
  draw(view: SoundView): void {
    const screen = this.element.querySelector('[data-sound-screen]');
    if (view.alarm) setDotAlarm(screen, view.alarm, COLUMNS);
    else { clearDotAlarm(screen); setDotName(screen, view.screen, COLUMNS, 'red', 2); }
    for (const lamp of SOUND_LAMPS) {
      const lampElement = this.element.querySelector<HTMLElement>(`[data-sound-lamp="${lamp}"]`);
      if (!lampElement) continue;
      lampElement.classList.toggle('on', view.lamps[lamp]);
      if (lampElement.title !== view.tips[lamp]) lampElement.title = view.tips[lamp];
    }
  }
}
