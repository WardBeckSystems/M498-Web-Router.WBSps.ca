/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 2 of 10: the generators: the POD-33 references and the Bit Spitter.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: VU (Volume Unit).
 */

import type { BitBuddySettings, Pod33Settings } from '../types';
import { OUT_SPEAKERS, IN_POD33, POD33_OUTPUTS, IN_BITBUDDY, isPod33Row } from '../kit';
import { RouterState } from './state';
import { POD_ON_KEY, FLOW_BITS } from './constants';

/** The router up to here: the generators: the POD-33 references and the Bit Spitter. Why: see the top of this file. */
export abstract class RouterGenerators extends RouterState {
  /** The POD-33 the old way (one unit): every reference on or off together. Why: the old control of one unit stays. */
  setPod33(on: boolean, sync = true): void {
    this.pod33On.forEach((_, referenceIndex) => this.setPod33Reference(referenceIndex, on, false));
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
  }

  /**
   * Reference n on or off by itself (the others untouched): its own flow on the TAP, its own scope and VU.
   *
   * Why: each reference is a generator by itself.
   */
  setPod33Reference(referenceIndex: number, on: boolean, sync = true): void {
    if (referenceIndex < 0 || referenceIndex >= POD33_OUTPUTS) return;
    this.pod33On[referenceIndex] = on;
    try { localStorage.setItem(POD_ON_KEY, JSON.stringify(this.pod33On)); } catch { /* private window */ }
    this.sendReference(referenceIndex);
    this.playLocal();
    this.restartSpitterIfExternal();
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
    this.kick();
  }

  /**
   * The input picked is reference n: the TAP plays it into the input bus too (the others only on their flows).
   *
   * Why: only the reference picked goes into the input bus.
   */
  protected listening(referenceIndex: number): boolean {
    return this.activeInput === IN_POD33 + referenceIndex && this.pod33On[referenceIndex];
  }

  /** reference n as this page has it, to the TAP. Why: each reference control sends its state. */
  protected sendReference(referenceIndex: number): void {
    this.post('/api/test_tone', { ref: referenceIndex, ...this.toneBody({ ...this.pod33Configuration, ...this.pod33Outputs[referenceIndex] }), restart: this.pod33On[referenceIndex], listen: this.listening(referenceIndex) });
  }

  /**
   * Sends to the Tap, on connecting, only the references that the Tap has differently (reconcile compares each). It never
   * sends all four again (user, 2026-12-09: "no tap for a few seconds": four POSTs that each restarted the tones held
   * the connections of the page).
   *
   * Why: the Tap must have the references as this page has them, without restarting all tones.
   */
  protected pushReferences(): void {
    void this.reconcile();
  }

  /**
   * The browser's own copy plays the reference picked as the input (while on), nothing else.
   *
   * Why: without the Tap the page plays the reference itself.
   */
  protected playLocal(): void {
    const referenceIndex = this.activeInput - IN_POD33;
    if (isPod33Row(this.activeInput) && this.pod33On[referenceIndex]) this.audio?.startPod33Generator({ ...this.pod33Configuration, ...this.pod33Outputs[referenceIndex] });
    else this.audio?.stopPod33Generator();
  }

  /**
   * Another input took over (the meter keys): the POD-33's references keep running, only nothing listens to them here.
   *
   * Why: another input took over, but the references keep running.
   */
  quietPod33(): void {
    this.audio?.stopPod33Generator();
  }

  /** Turns the Bit Spitter on or off in the Tap and on this page. Why: the Bit Spitter control calls it. */
  setBitBuddy(on: boolean, sync = true): void {
    this.bbLocalAt = Date.now();
    this.post('/api/bitbuddy', on ? this.bitBuddyPayload() : { active: false });
    this.applyBitBuddy(on, sync);
    this.kick();
  }

  /**
   * Local state for the shared Bit Buddy; sound comes from the browser only when the daemon is away.
   *
   * Why: each page reflects the one generator.
   */
  protected applyBitBuddy(on: boolean, sync = true): void {
    this.bitBuddyEngaged = on;
    this.route(IN_BITBUDDY, OUT_SPEAKERS, on);
    if (on && !this.daemonOnline) this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
    else this.audio?.stopBitBuddyGenerator();
    // With the TAP the spitter plays there: the meters read its flow (else they hear nothing)
    if (on && this.daemonOnline && this.activeInput === IN_BITBUDDY) this.onPlayFlow?.(FLOW_BITS);
    if (sync) { this.syncMonitor(); this.hintFlow(); this.refresh(); }
  }

  /** Gives the body of POST /api/bitbuddy for the settings of this page. Why: setBitBuddy and the restarts send it. */
  protected bitBuddyPayload() {
    const bitBuddy = this.bitBuddyConfiguration;
    return {
      active: true, pattern: bitBuddy.pattern, pro_mode: bitBuddy.proMode, audio_data: bitBuddy.audioData === 'audio', sample_rate: bitBuddy.sampleRate,
      level_db: bitBuddy.level, tone_hz: bitBuddy.tone, ext: bitBuddy.ext, ch_b: bitBuddy.bOff ? 'off' : bitBuddy.invert ? (bitBuddy.cycle ? 'cycle_invert' : 'invert') : bitBuddy.cycle ? 'cycle' : 'on',
      validity: bitBuddy.invalid, fault: bitBuddy.fault ?? 'clean', ext_locked: this.externalReferenceLocked,
    };
  }

  /**
   * The Bit Spitter's looped file (WAV (Waveform Audio File Format) / MP3, decoded by the page): sent to the TAP as 16-bit stereo so it plays there
   * too, then selected as the source.
   *
   * Why: the user can loop a file on the Bit Spitter.
   */
  async setBitBuddyFile(name: string, left: Float32Array, right: Float32Array, rate: number): Promise<boolean> {
    let ok = true;
    if (this.daemonOnline) {
      const pcm = new Int16Array(left.length * 2);
      for (let sampleIndex = 0; sampleIndex < left.length; sampleIndex++) {
        pcm[2 * sampleIndex] = Math.max(-32768, Math.min(32767, Math.round(left[sampleIndex] * 32767)));
        pcm[2 * sampleIndex + 1] = Math.max(-32768, Math.min(32767, Math.round(right[sampleIndex] * 32767)));
      }
      const bytes = new Uint8Array(pcm.buffer);
      let bin = '';
      for (let byteIndex = 0; byteIndex < bytes.length; byteIndex += 0x8000) bin += String.fromCharCode(...bytes.subarray(byteIndex, byteIndex + 0x8000));
      ok = await fetch(`${this.daemonUrl}/api/bitbuddy/file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, rate, pcm_b64: btoa(bin) }),
      }).then((response) => response.ok, () => false);
    }
    this.setBitBuddyConfiguration({ pattern: 'file', fileName: name });
    return ok;
  }

  /**
   * The settings handed to the audio engine: `ext` there means "`EXT` selected and unlocked" (muted).
   *
   * Why: the engine mutes the generator when `EXT` has no lock.
   */
  private spitterAudioSettings(): BitBuddySettings {
    const bitBuddy = this.bitBuddyConfiguration;
    return { ...bitBuddy, ext: bitBuddy.ext && !this.externalReferenceLocked };
  }

  /**
   * Restarts the Bit Spitter when it is on `EXT`. Why: the Bit Spitter must lock again when the POD-33 reference changes.
   */
  private restartSpitterIfExternal(): void {
    if (!this.bitBuddyEngaged || !this.bitBuddyConfiguration.ext) return;
    // `EXT` follows the POD-33 reference: the TAP or the browser re-locks (or mutes)
    if (this.daemonOnline) this.post('/api/bitbuddy', { ...this.bitBuddyPayload(), restart: true });
    else this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
  }

  /**
   * Plays POD-33 output n (0-3): it becomes the output that the POD-33 sends (its own frequency, level and channel, the
   * reference of the unit), and the POD-33 runs.
   *
   * Why: the POD-33 control plays one output.
   */
  playPod33Output(outputIndex: number): void {
    this.usePod33Output(outputIndex);
    this.setPod33Reference(outputIndex, true);
  }

  /** Makes POD-33 output n the output being played. Why: pod33Configuration is the output being played. */
  protected usePod33Output(outputIndex: number): void {
    this.pod33Out = Math.max(0, Math.min(POD33_OUTPUTS - 1, outputIndex));
    Object.assign(this.pod33Configuration, this.pod33Outputs[this.pod33Out]);
  }

  /** The output being played, as the TAP's /api/test_tone takes it. Why: each reference control sends it. */
  protected toneBody(settings: Pod33Settings = this.pod33Configuration) {
    return { freq: settings.freq, freq_r: settings.freqR ?? null, level_db: settings.levelDb, channel: settings.channelMode, beep_hz: settings.beep ?? 0, beep_left: !!settings.beepLeft, pps: settings.pps ?? 0, identity: settings.identity ?? 'none' };
  }

  /** Update one POD-33 output (0-3); the one playing restarts with it. Why: the POD-33 control changes one output. */
  setPod33Output(outputIndex: number, patch: Partial<Pick<Pod33Settings, 'freq' | 'freqR' | 'levelDb' | 'channelMode' | 'beep' | 'beepLeft' | 'pps' | 'identity'>>): void {
    const out = this.pod33Outputs[outputIndex];
    if (!out) return;
    Object.assign(out, patch);
    if (outputIndex === this.pod33Out) Object.assign(this.pod33Configuration, patch);
    if (this.pod33On[outputIndex]) this.sendReference(outputIndex);
    if (this.activeInput === IN_POD33 + outputIndex) this.playLocal();
    this.refresh();
  }

  /**
   * Update POD-33 settings (restarts the generator if it is running). Frequency, level and  channel apply to the output
   * being played; the reference lock to the whole unit.
   *
   * Why: the POD-33 control changes the unit.
   */
  setPod33Configuration(patch: Partial<Pod33Settings>): void {
    const { refClock: _referenceClock, ...perOut } = patch;
    Object.assign(this.pod33Outputs[this.pod33Out], perOut);
    Object.assign(this.pod33Configuration, patch);
    if (this.pod33On[this.pod33Out]) this.sendReference(this.pod33Out);
    this.playLocal();
    this.restartSpitterIfExternal();
    this.refresh();
  }

  /**
   * Update the M452S settings (restarts the generator if it is running). Why: the Bit Spitter control changes its settings.
   */
  setBitBuddyConfiguration(patch: Partial<BitBuddySettings>): void {
    Object.assign(this.bitBuddyConfiguration, patch);
    if (!this.bitBuddyEngaged) { /* off: just remember the settings */ }
    else if (this.daemonOnline) this.post('/api/bitbuddy', { ...this.bitBuddyPayload(), restart: true });
    else this.audio?.startBitBuddyGenerator(this.spitterAudioSettings());
    this.refresh();
  }

  // Declared here, made in a later part of the router.
  protected abstract syncMonitor(): void;
  protected abstract kick(): void;
  protected abstract reconcile(): Promise<void>;
  protected abstract hintFlow(): void;
  protected abstract route(row: number, column: number, on: boolean): void;
}
