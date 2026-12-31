/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 9 of 10: the meters: the level of each source, the sound card and tab probes, and the needles.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: VU (Volume Unit), XTM (Ward-Beck XTM console), MXL (Media eXchange Layer), RMS (Root Mean Square).
 */

import type { BrowserTabInformation, WebRouterLevels } from '../types';
import { clampDecibels, squareAngle, SQUARE_PIVOT } from '../vu-meter';
import { isShown } from '../../../src/modules/visible-loop';
import { INPUTS, OUTPUTS, METERS, OUT_SPEAKERS, OUT_POD33, OUT_POD33_LOW, OUT_BITS, IN_POD33, IN_BITBUDDY, IN_TAB, IN_SOUNDCARD, isPod33Row, ROW_FLOW, ROW_RECEIVER } from '../kit';
import { RouterRendering } from './rendering';
import { identityGate, type StereoIdentity } from '../../../src/core/tone-identity';

/** A POD-33 output's level under an identity pattern: each side at `level`, or at the foot of the scale in its gap (XTM issue 434). */
function pod33IdentityDecibels(identity: StereoIdentity, mode: string, level: number): [number, number] {
  const [left, right] = identityGate(identity, Date.now() / 1000);
  return [mode === 'right' || !left ? -60 : level, mode === 'left' || !right ? -60 : level];
}

/** The router up to here: the meters: the level of each source, the sound card and tab probes, and the needles. Why: see the top of this file. */
export abstract class RouterMeters extends RouterRendering {
  /**
   * A POD-33 output's level (VU decibels L, R) from its own settings (default: the one playing).
   *
   * Why: the meters show the generator without the audio.
   */
  protected pod33Decibels(outputIndex = this.pod33Out): [number, number] {
    const { levelDb: levelDecibels, channelMode: mode, freq: frequency, beep, beepLeft, pps: pulsesPerSecond, identity } = this.pod33Outputs[outputIndex] ?? this.pod33Configuration;
    const cal = frequency === 0 || levelDecibels <= -100 ? -60 : levelDecibels + 18; // dBFS → VU (0 VU = -18 dBFS)
    // A beep: the tone is off for the second half of each 1/beep s, on both sides or the left only (as the TAP makes it)
    // (on the clock, as the TAP counts it: every tick on the UTC (Coordinated Universal Time) second; a pulse-per-second pulse is too short to show, so it flicks)
    const gap = pulsesPerSecond ? ((Date.now() / 1000) * pulsesPerSecond) % 1 >= Math.max(0.1, 0.01 * pulsesPerSecond) : !!beep && ((Date.now() / 1000) * beep) % 1 >= 0.5;
    if (identity && identity !== 'none') return pod33IdentityDecibels(identity, mode, cal);
    return [mode === 'right' || gap ? -60 : cal, mode === 'left' || (gap && !beepLeft) ? -60 : cal];
  }

  /**
   * Gives the level of the Bit Spitter (VU decibels L, R) from its settings. Why: the meters show the generator without the
   * audio.
   */
  private bitBuddyDecibels(): [number, number] {
    const bitBuddy = this.bitBuddyConfiguration, pattern = bitBuddy.pattern;
    if (bitBuddy.ext && !this.externalReferenceLocked) return [-60, -60]; // `EXT` with no reference: clock stopped, muted
    const base = pattern === 'tone' ? (bitBuddy.level === null ? -60 : bitBuddy.level) : pattern === 'minmax' ? -1 : -14;
    const jitter = pattern === 'tone' ? 0 : Math.sin(Date.now() / 90) * 1.5;
    const secondMuted = bitBuddy.bOff || (bitBuddy.cycle && Math.floor(Date.now() / 520) % 2 === 1);
    return [base + jitter, secondMuted ? -60 : base - jitter];
  }

  /**
   * Moves the L, R and PHASE needles of one meter. Why: each meter of the router uses it.
   * A needle is written only when its angle changed. Why (XTM #76): each write of `transform`, even the same value,
   * makes a style recalc; a meter at rest (no signal, a steady tone) wrote about 2,400 of them a second.
   */
  protected setMeter(left: Element | undefined, right: Element | undefined, decibelsLeft: number, decibelsRight: number, phaseNeedle?: Element | null, phase = 0): void {
    const angle = (decibels: number) => squareAngle(decibels).toFixed(1);
    const [pivotHorizontal, pivotVertical] = SQUARE_PIVOT;
    const put = (element: Element | null | undefined, transform: string) => { if (element && element.getAttribute('transform') !== transform) element.setAttribute('transform', transform); };
    put(left, `rotate(${angle(decibelsLeft)} ${pivotHorizontal} ${pivotVertical})`);
    put(right, `rotate(${angle(decibelsRight)} ${pivotHorizontal} ${pivotVertical})`);
    if (phaseNeedle) {
      // PHASE on the face's percentage scale (100% = 0 VU): p% = 20·log10(p) VU, at rest with nothing
      const clamped = Math.max(0, Math.min(1, phase));
      put(phaseNeedle, `rotate(${clamped > 0.01 ? angle(20 * Math.log10(clamped)) : angle(-60)} ${pivotHorizontal} ${pivotVertical})`);
    }
  }

  /**
   * PHASE needle position of a pair on the percentage scale, (correlation + 1) / 2: 1 (100 %) in phase, 0.5 (50 %) one
   * side only, 0 (0 %) fully out of phase (user, 2026-12-01: "100 % out of phase → 0").
   *
   * Why: the PHASE needle needs a position.
   */
  private static phasePosition(levels: [number, number], kind: 'stereo' | 'invert' | 'one'): number {
    const leftOn = levels[0] > -55, rightOn = levels[1] > -55;
    if (!leftOn && !rightOn) return 0;
    if (!(leftOn && rightOn) || kind === 'one') return 0.5;
    return kind === 'invert' ? 0 : 1;
  }

  /**
   * What a row carries, for its PHASE needle (live audio uses the engine's correlation).
   *
   * Why: the PHASE needle of each row.
   */
  protected rowPhase(rowIndex: number, levels: [number, number], correlation: number | null): number {
    if (isPod33Row(rowIndex)) {
      const mode = (this.pod33Outputs[rowIndex - IN_POD33] ?? this.pod33Configuration).channelMode;
      return RouterMeters.phasePosition(levels, mode === 'invert' ? 'invert' : mode === 'stereo' ? 'stereo' : 'one');
    }
    if (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged) {
      const bitBuddy = this.bitBuddyConfiguration;
      return RouterMeters.phasePosition(levels, bitBuddy.bOff ? 'one' : bitBuddy.invert ? 'invert' : 'stereo');
    }
    if (correlation === null || (levels[0] <= -55 && levels[1] <= -55)) return 0;
    return Math.max(0, Math.min(1, (correlation + 1) / 2));
  }

  /**
   * Name channel 2 after the shared tab and show its origin, format and live level. Why: the user sees what the shared tab
   * is.
   */
  private renderTabStrip(levels?: WebRouterLevels | null): void {
    const information = this.tabInformation;
    const key = information ? `${information.title}|${information.origin}|${information.sampleRate}|${information.channelCount}|${information.startedAt}` : '';
    if (key !== this.tabKey) {
      this.tabKey = key;
      this.tabPeak = -120;
      const kind = !information ? 'Browser Tab' : information.surface === 'browser' ? 'Tab' : information.surface === 'window' ? 'Window' : 'Screen';
      const name = information ? `${kind}: ${information.title}` : 'Browser Tab';
      this.setWhat(IN_TAB, information ? information.title : 'nothing shared');
      const row = this.container.querySelector('#wrRowName' + IN_TAB);
      if (row) { row.textContent = `${IN_TAB + 1}: ${name.length > 30 ? name.slice(0, 29) + '…' : name}`; (row as HTMLElement).title = information ? this.tabTooltip(information) : ''; }
      this.container.querySelectorAll<HTMLElement>(`[id="wrInStrip${IN_TAB}"]`).forEach((strip) => { strip.title = information ? this.tabTooltip(information) : `${INPUTS[IN_TAB].name} — ${INPUTS[IN_TAB].sub}`; });
    }
    if (!this.tabInformationElement) return;
    if (!information) { this.tabInformationElement.textContent = ''; return; }
    const live = this.activeInput === IN_TAB && levels?.dbfs;
    let levelText = '';
    if (live) {
      const peak = Math.max(levels!.dbfs![0], levels!.dbfs![1]);
      this.tabPeak = Math.max(peak, this.tabPeak - 0.15); // slow-falling peak hold
      levelText = ` · ${peak > -100 ? peak.toFixed(1) : '-∞'} dBFS (pk ${this.tabPeak > -100 ? this.tabPeak.toFixed(1) : '-∞'})`;
    }
    const fmt = [information.origin, information.sampleRate ? `${(information.sampleRate / 1000).toFixed(1)} kHz` : '', information.channelCount ? `${information.channelCount} ch` : '']
      .filter(Boolean).join(' · ');
    this.tabInformationElement.textContent = `${fmt}${levelText}`;
  }

  /**
   * Gives the tooltip of the shared tab: its origin, track, format, surface and start time.
   *
   * Why: the details of the tab are on hover, not on the screen.
   */
  private tabTooltip(information: BrowserTabInformation): string {
    const lines = [
      `Shared ${information.surface === 'browser' ? 'tab' : information.surface}: ${information.title}`,
      information.origin ? `Origin: ${information.origin}` : '',
      information.audioLabel ? `Audio track: ${information.audioLabel}` : '',
      information.sampleRate ? `Format: ${information.sampleRate} Hz · ${information.channelCount ?? '?'} ch` : '',
      information.width && information.height ? `Surface: ${information.width}×${information.height}` : '',
      `Shared since ${new Date(information.startedAt).toLocaleTimeString()}`,
    ];
    return lines.filter(Boolean).join('\n');
  }

  /** TAP flows behind the inputs: POD-33 AES1-4 (reference tone), Bit Buddy, the two receivers. */
  private static readonly SOURCE_FLOWS: Record<string, number[]> = {
        'wbs-flow-bit-spitter': [IN_BITBUDDY],
    'wbs-network-ams81': [7],
    'wbs-moip-ams81': [8],
  };

  /** The streams as received, every channel (the rows above route their AMS-81 fold) */
  private static readonly RECEIVER_FLOWS: Record<string, number> = { 'wbs-network-rx': 7, 'wbs-moip-rx': 8 };

  protected outputChannels: Record<number, number[]> = {};

  /** Each MXL output's own flow: flow → output indexes (X67-1 … 6, in OUTPUTS' order) */
  private static readonly OUT_FLOWS: Record<string, number[]> = Object.fromEntries(
    [['wbs-flow-master-stereo', 'X67-1'], ['wbs-flow-ref-tone', 'X67-2'], ['wbs-flow-ref-tone-low', 'X67-3'], ['wbs-flow-bit-spitter', 'X67-4'],
      ['wbs-network-ams81', 'X67-5'], ['wbs-moip-ams81', 'X67-6']].map(([flow, tag]) => [flow, [OUTPUTS.findIndex((output) => output.tag === tag)]]));

  /**
   * Keep every source's level fresh: TAP flow meters (5 a second) and the sound card probe.
   *
   * Why: each input is always metered.
   */
  private listen(): void {
    const now = performance.now();
    if (!this.sourcesBusy && now - this.sourcesPolledAt > 200) {
      this.sourcesPolledAt = now;
      this.sourcesBusy = true;
      const drop = () => { for (const rowKey of Object.keys(this.sourceDecibels)) if (+rowKey !== IN_SOUNDCARD && +rowKey !== IN_TAB) delete this.sourceDecibels[+rowKey]; this.sourceChannels = {}; this.outputChannels = {}; };
      // heads and peak / RMS only (full= names no flow): the levels are all this reads, and the 60 min/max bins of
      // every flow were 645 kilobytes five times a second (2026-12-11 network capture); the same ask as the DATA view's, so one answer
      fetch(`${this.daemonUrl}/api/mxl/rings?bins=360&full=`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          drop();
          this.sourceChannels = {};
          this.outputChannels = {};
          // RMS dBFS → VU (0 VU = -18 dBFS, EBU (European Broadcasting Union) alignment)
          const vu = (channel: any) => (typeof channel?.rms_db === 'number' && channel.rms_db > -100 ? channel.rms_db + 18 : -60);
          for (const flow of reply?.flows ?? []) {
            const receiverRow = RouterMeters.RECEIVER_FLOWS[flow.flow_id];
            if (receiverRow !== undefined && (flow.channels ?? []).length > 2) this.sourceChannels[receiverRow] = flow.channels.map(vu);
            // every metering point N channels: an output's flow, an input's flow, all channels
            const channelCount = (flow.channels ?? []).length;
            for (const outputIndex of RouterMeters.OUT_FLOWS[flow.flow_id] ?? []) if (channelCount > 2) this.outputChannels[outputIndex] = flow.channels.map(vu);
            for (const rowIndex of RouterMeters.SOURCE_FLOWS[flow.flow_id] ?? []) if (channelCount > 2 && receiverRow === undefined && !this.sourceChannels[rowIndex]) this.sourceChannels[rowIndex] = flow.channels.map(vu);
            const rows = [...(RouterMeters.SOURCE_FLOWS[flow.flow_id] ?? []).filter((rowIndex) => ROW_RECEIVER[rowIndex] === undefined),
              ...Object.keys(ROW_RECEIVER).map(Number).filter((rowIndex) => ROW_FLOW(rowIndex) === flow.flow_id)];
            if (!rows.length) continue;
            const channels = flow.channels ?? [];
            // a 5.1 flow (the AMS-81's Lo/Ro, passed through) on a stereo VU: its ITU (International Telecommunication Union) fold, in power
            const power = (channel: any) => (typeof channel?.rms_db === 'number' && channel.rms_db > -100 ? 10 ** (channel.rms_db / 10) : 0);
            const fold = (front: number, surround: number) => { const sum = power(channels[front]) + 0.5 * power(channels[2]) + 0.5 * power(channels[surround]); return sum > 0 ? 10 * Math.log10(sum) + 18 : -60; };
            const levels: [number, number] = channels.length >= 6 ? [fold(0, 4), fold(1, 5)] : [vu(channels[0]), vu(channels[1] ?? channels[0])];
            rows.forEach((rowIndex) => { this.sourceDecibels[rowIndex] = levels; });
          }
        })
        .catch(drop)
        .finally(() => { this.sourcesBusy = false; });
    }
    this.probeSoundCard();
    this.probeTab();
  }

  /**
   * Keeps a small analyser on the shared tab (the share stays open) while another input plays.
   *
   * Why: the meter of channel 2 shows the tab while another input plays.
   */
  private probeTab(): void {
    const stream = this.audio?.tabStream?.() ?? null;
    if (this.tabProbe && this.tabProbe.stream !== stream) {
      void this.tabProbe.context.close();
      this.tabProbe = null;
      delete this.sourceDecibels[IN_TAB];
    }
    if (!stream) return;
    if (!this.tabProbe) {
      const context = new AudioContext();
      const split = context.createChannelSplitter(2);
      context.createMediaStreamSource(stream).connect(split);
      const an = [0, 1].map((channelIndex) => { const analyser = context.createAnalyser(); analyser.fftSize = 2048; split.connect(analyser, channelIndex); return analyser; });
      this.tabProbe = { context: context, analysers: an, stream };
    }
    const rms = (analyser: AnalyserNode) => {
      analyser.getFloatTimeDomainData(this.soundCardSamples);
      let sum = 0;
      for (let sampleIndex = 0; sampleIndex < this.soundCardSamples.length; sampleIndex++) sum += this.soundCardSamples[sampleIndex] * this.soundCardSamples[sampleIndex];
      const level = Math.sqrt(sum / this.soundCardSamples.length);
      return level > 1e-5 ? 20 * Math.log10(level) + 18 : -60;
    };
    const previous = this.sourceDecibels[IN_TAB] ?? [-60, -60];
    const smoothing = 0.12;
    const [left, right] = this.tabProbe.analysers;
    this.sourceDecibels[IN_TAB] = [previous[0] + (rms(left) - previous[0]) * smoothing, previous[1] + (rms(right) - previous[1]) * smoothing];
  }

  /**
   * Channel 1 listens to its sound card all the time (its own small analyser, not the meter's input).
   *
   * Why: the meter of channel 1 shows the sound card all the time.
   */
  private probeSoundCard(): void {
    const id = this.scDevice || 'default';
    if (this.soundCardProbe && this.soundCardProbe.id !== id) this.closeProbe();
    if (!this.soundCardProbe) {
      if (this.scOpening || this.scDenied || !navigator.mediaDevices?.getUserMedia) return;
      this.scOpening = true;
      navigator.mediaDevices.getUserMedia({ audio: { deviceId: this.scDevice ? { exact: this.scDevice } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } })
        .then((stream) => {
          const context = new AudioContext();
          const source = context.createMediaStreamSource(stream);
          const split = context.createChannelSplitter(2);
          source.connect(split);
          const an = [0, 1].map((channelIndex) => { const analyser = context.createAnalyser(); analyser.fftSize = 2048; split.connect(analyser, channelIndex); return analyser; });
          this.soundCardProbe = { context: context, analysers: an, stream, id };
          void this.loadSoundCards(); // names are readable now
        })
        .catch(() => { this.scDenied = true; })
        .finally(() => { this.scOpening = false; });
      return;
    }
    const rms = (analyser: AnalyserNode) => {
      analyser.getFloatTimeDomainData(this.soundCardSamples);
      let sum = 0;
      for (let sampleIndex = 0; sampleIndex < this.soundCardSamples.length; sampleIndex++) sum += this.soundCardSamples[sampleIndex] * this.soundCardSamples[sampleIndex];
      const level = Math.sqrt(sum / this.soundCardSamples.length);
      return level > 1e-5 ? 20 * Math.log10(level) + 18 : -60; // dBFS → VU, 0 VU = -18 dBFS
    };
    const [left, right] = this.soundCardProbe.analysers;
    const previous = this.sourceDecibels[IN_SOUNDCARD] ?? [-60, -60];
    const smoothing = 0.12; // about 300 milliseconds VU ballistics at 60 frames a second
    this.sourceDecibels[IN_SOUNDCARD] = [previous[0] + (rms(left) - previous[0]) * smoothing, previous[1] + (rms(right) - previous[1]) * smoothing];
  }

  /** Stops the sound card probe. Why: destroy and a new sound card stop the old one. */
  protected closeProbe(): void {
    this.soundCardProbe?.stream.getTracks().forEach((track) => track.stop());
    void this.soundCardProbe?.context.close();
    this.soundCardProbe = null;
    delete this.sourceDecibels[IN_SOUNDCARD];
  }

  /** Per-frame hook: move needles from the host's live levels. Why: the host calls it on each frame. */
  render(levels?: WebRouterLevels | null): void {
    if (!this.built || !isShown(this.container)) return; // lazy: the needles move only while the router is on screen
    const vuLeft = levels?.vuDecibels ? levels.vuDecibels[0] : -60;
    const vuRight = levels?.vuDecibels ? levels.vuDecibels[1] : -60;
    const needles = this.needles;
    if (this.externalSource !== this.wasExternal) { this.wasExternal = this.externalSource; this.refresh(); }
    // on screen as the IntersectionObserver says (no layout read: the frame's other meters write before this runs, so
    // an offsetWidth here forced a layout every frame; XTM#70, a trace 2026-12-11: 2 071 of them, 4.5 s)
    const mirrorShown = isShown(this.container.querySelector<HTMLElement>('.wr-part-2'));
    this.renderTabStrip(levels);

    // Each input's own level: generators from their settings, the playing source from the engine.
    this.listen();
    // Every input is always listening: its own level, whether it is playing or not.
    const rowDecibels = INPUTS.map((_, rowIndex): [number, number] => {
      // A POD-33 output has signal only while the POD-33 runs (if it glows it goes)
      if (ROW_RECEIVER[rowIndex] !== undefined) return this.sourceDecibels[rowIndex] ?? [-60, -60];
      if (isPod33Row(rowIndex)) return this.pod33On[rowIndex - IN_POD33] ? this.pod33Decibels(rowIndex - IN_POD33) : [-60, -60];
      if (this.sourceDecibels[rowIndex]) return this.sourceDecibels[rowIndex];
      if (rowIndex === IN_BITBUDDY && this.bitBuddyEngaged) return this.bitBuddyDecibels();
      if (rowIndex === this.activeInput && !this.externalSource && (rowIndex !== IN_TAB || this.tabInformation)) return [vuLeft, vuRight];
      return [-60, -60];
    });
    this.inputDecibels = rowDecibels;
    const correlation = typeof levels?.phaseCorrelation === 'number' ? levels.phaseCorrelation : null;
    const rowPhases = rowDecibels.map((levels, rowIndex) => this.rowPhase(rowIndex, levels, rowIndex === this.activeInput ? correlation : null));
    rowDecibels.forEach((levels, rowIndex) => this.setMeter(needles.inputLeft[rowIndex], needles.inputRight[rowIndex], levels[0], levels[1], needles.inputPhase[rowIndex], rowPhases[rowIndex]));
    // the mirror's needles only while the second rack shows (lazy)
    if (mirrorShown) rowDecibels.forEach((levels, rowIndex) => this.setMeter(needles.mirrorLeft[rowIndex], needles.mirrorRight[rowIndex], levels[0], levels[1], needles.mirrorPhase[rowIndex], rowPhases[rowIndex]));
    this.drawChannelBars();
    this.fallbackTick(rowDecibels);
    // A connected crosspoint's red LED glows while signal goes through it (if it glows it goes; user, 2026-12-03)
    if (!this.crosspointKeys.length || !this.crosspointKeys[0].isConnected || !this.crosspointKeys[this.crosspointKeys.length - 1].isConnected) this.crosspointKeys = [...this.container.querySelectorAll<HTMLElement>('.wr-matrix-btn[data-row]')];
    this.crosspointKeys.forEach((button) => {
      const rowIndex = +button.dataset.row!, outputIndex = +button.dataset.col!;
      const levels = rowDecibels[rowIndex];
      button.classList.toggle('wr-signal', this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex) && !this.outMutes[outputIndex] && Math.max(levels[0], levels[1]) > -50);
    });
    // An output hears the power sum of the inputs routed to it, so each meter shows its own inputs.
    const sumDecibels = (levels: number[]) => {
      const power = levels.reduce((total, level) => total + (level > -60 ? Math.pow(10, level / 10) : 0), 0);
      return power > 0 ? 10 * Math.log10(power) : -60;
    };

    OUTPUTS.forEach((_, outputIndex) => {
      const dim = (this.outDims[outputIndex] ? -20 : 0)
        + (outputIndex === OUT_SPEAKERS ? 20 * Math.log10(Math.max(1e-3, this.speakerLevel)) : 0);
      let levels: [number, number] = [-60, -60];
      if (!this.outMutes[outputIndex]) {
        // X67-2 sends reference 1's own flow; X67-3 the low tone (always running)
        if (outputIndex === OUT_POD33 && this.pod33On[0]) levels = this.pod33Decibels(0);
        else if (outputIndex === OUT_POD33_LOW) levels = [0, 0];
        else if (outputIndex === OUT_BITS && this.bitBuddyEngaged) {
          // The transmitter's L channel blinks on the Bit Spitter's about 0.5 s cycle
          const bits = this.bitBuddyDecibels();
          levels = [Math.floor(Date.now() / 520) % 2 === 1 ? -60 : bits[0], bits[1]];
        }
        else {
          const routed = INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex));
          if (routed.length) levels = [sumDecibels(routed.map((rowIndex) => rowDecibels[rowIndex][0])), sumDecibels(routed.map((rowIndex) => rowDecibels[rowIndex][1]))];
          else if (this.externalSource && outputIndex < METERS) levels = [vuLeft, vuRight]; // an MXL flow drives the meters directly
        }
        levels = [clampDecibels(levels[0] + dim), clampDecibels(levels[1] + dim)];
      }
      this.outputDecibels[outputIndex] = levels;
      // an output's phase: its live routed input's (the first), or the engine's for an MXL feed
      const source = INPUTS.map((_, rowIndex) => rowIndex).find((rowIndex) => this.matrix[rowIndex][outputIndex] && this.isInputLive(rowIndex));
      const outputPhase = this.outMutes[outputIndex] || (levels[0] <= -55 && levels[1] <= -55) ? 0
        : source !== undefined ? rowPhases[source] : correlation !== null ? Math.max(0, Math.min(1, 0.75 + 0.25 * correlation)) : 0;
      this.setMeter(needles.outputLeft[outputIndex], needles.outputRight[outputIndex], levels[0], levels[1], needles.outputPhase[outputIndex], outputPhase);
    });
  }
}
