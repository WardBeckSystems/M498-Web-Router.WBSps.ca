/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The public types of the Web Router and the defaults of its generators.
 *
 * Why a separate file: the router imports nothing from its host. The host and the router agree on these types only.
 * Used by web-router.ts, the module files and the XTM (Ward-Beck XTM console), through index.ts.
 */

import type { StereoIdentity } from '../../src/core/tone-identity';

/** The settings of one POD-33 output. Why: the router, the POD-33 panel and the audio engine share them. */
export interface Pod33Settings {
  /** 100, 400, 1000, 0 (silence), in hertz. */
  freq: number;
  /** Split tone: the frequency of the right channel (for example 1 kilohertz left / 4 kilohertz right); null = the same as left. */
  freqR?: number | null;
  /** Beeps each second (1, 2, 3, 4: a beep each 1/1, 1/2, 1/3, 1/4 s); 0 or absent = a steady tone. */
  beep?: number;
  /** Beeps only the left channel (the right stays steady): a stereo ident. */
  beepLeft?: boolean;
  /** The stereo identity pattern (XTM issue 434); absent = none. With a pattern, the beeps and the pulses do nothing. */
  identity?: StereoIdentity;
  /** Pulses each second (1, 2, 10): a 10 milliseconds 400 hertz square pulse on each tick of the UTC (Coordinated Universal Time) second; 0 = none. */
  pps?: number;
  /** 0 … −40 decibels full scale; −100 = off. */
  levelDb: number;
  refClock: 'video' | 'aes' | 'int48' | 'int96';
  channelMode: 'stereo' | 'left' | 'right' | 'invert';
}

/** The settings of the Bit Buddy (M452S Bit Spitter). Why: the router, its panel, the engine and the Tap share them. */
export interface BitBuddySettings {
  /** The source: a tone, noise, test patterns or a looped WAV (Waveform Audio File Format) / MP3 file. */
  pattern: 'sweep' | 'tone' | 'pink' | 'white' | 'brown' | 'walk1s' | 'prbs' | 'minmax' | 'file';
  sampleRate: 48000 | 44100 | 32000 | 96000;
  /** true = Professional AES3, false = Consumer S/PDIF. */
  proMode: boolean;
  /** PCM (Pulse-Code Modulation) audio or a non-audio bitstream. */
  audioData: 'audio' | 'data';
  // The front panel of the M452S Bit Spitter, after the ABS-1 (abs1v103.asm PROCESS).
  /** The AUDIO LEVEL lamps: 0 / −12 / −20 decibels full scale; null = OFF. */
  level: 0 | -12 | -20 | null;
  /** TONE: 1 kilohertz / 400 hertz. */
  tone: 1000 | 400;
  /** SAMPLE RATE set to `EXT` (lock to an AES (Audio Engineering Society) reference). */
  ext: boolean;
  /** `CHB` CYCLE: channel B on and off about every 0.5 seconds. */
  cycle: boolean;
  /** `CHB` INVERT: channel B out of phase. */
  invert: boolean;
  /** `CHB` OFF: channel B muted. */
  bOff: boolean;
  /** INVALID: the validity bit set on the AES stream. */
  invalid: boolean;
  /** A fault on the AES3 line (what the receiver hears). */
  fault: 'clean' | 'noise' | 'badeq' | 'jitter' | 'drop' | 'slip' | 'biphase' | 'noclock';
  /** The looped file's name (pattern 'file'). */
  fileName?: string;
}

/** The POD-33 defaults: 1 kilohertz at −18 decibels full scale (Ward-Beck EBU (European Broadcasting Union) 0 VU (Volume Unit) calibration), internal 48 kilohertz, stereo. Why: a new output starts here. */
export const DEFAULT_POD33_SETTINGS: Pod33Settings = {
  freq: 1000,
  levelDb: -18, // Ward-Beck EBU 0 VU calibration.
  refClock: 'int48',
  channelMode: 'stereo',
};

/** The Bit Buddy defaults: a sweep at 48 kilohertz, professional, −20 decibels full scale, clean. Why: a new page starts here. */
export const DEFAULT_BITBUDDY_SETTINGS: BitBuddySettings = {
  pattern: 'sweep',
  sampleRate: 48000,
  proMode: true,
  audioData: 'audio',
  level: -20,
  tone: 1000,
  ext: false,
  cycle: false,
  invert: false,
  bOff: false,
  invalid: false,
  fault: 'clean',
};

/** What the user shared through getDisplayMedia (channel 2). Why: the strip, the `WBR` module and the tooltip show it. */
export interface BrowserTabInformation {
  /** The title of the tab or window, or a default when the browser hides it. */
  title: string;
  /** 'browser' (tab) | 'window' | 'monitor'. */
  surface: string;
  /** The origin of the tab through Capture Handle, when the page gives it. */
  origin?: string;
  audioLabel?: string;
  sampleRate?: number;
  channelCount?: number;
  width?: number;
  height?: number;
  startedAt: number;
  live: boolean;
}

/**
 * The audio engine that the router drives. Any engine with these methods works.
 *
 * Why: the router imports nothing from its host; the XTM passes its engine.
 */
export interface WebRouterAudio {
  audioContext?: { state: string; resume(): Promise<void> } | null;
  setMonitor(enabled: boolean, volume?: number | null): void;
  setMonitorVolume(volume: number): void;
  /** Turns the Cue / HP output on or off (XTM: plays into the hardware output 2 bus of the Tap). */
  setCue?(enabled: boolean): unknown;
  /** Sends the monitor into the hardware output 1 bus of the Tap (true) or to the default output of the system (false). */
  setMonitorSink?(toTap: boolean): unknown;
  /** The stream of the shared tab, playing or parked. channel 2 keeps its level. */
  tabStream?(): MediaStream | null;
  /** Opens the sound card input; deviceId from enumerateDevices (null = the default input). */
  connectSoundCard(deviceId?: string | null): unknown;
  connectSystemAudio(surface: 'browser', forcePrompt?: boolean): unknown;
  startPod33Generator(settings: Pod33Settings): void;
  stopPod33Generator(): void;
  startBitBuddyGenerator(settings: BitBuddySettings): void;
  stopBitBuddyGenerator(): void;
  startTestGenerator(type: string): void;
  /** The kind of the current meter source; 'mxl' = an MXL (Media eXchange Layer) flow (picked outside the router) has the meters. */
  sourceType?: string;
  /** The shared tab / window behind channel 2, if any. */
  tabInformation?: BrowserTabInformation | null;
}

/** The meter levels of one frame (decibels for each channel, L then R). Why: `render` takes them. */
export interface WebRouterLevels {
  vuDecibels?: ArrayLike<number>;
  dbfs?: ArrayLike<number>;
  /** The L/R correlation, −1 (out of phase) … +1 (in phase), for the PHASE needles. */
  phaseCorrelation?: number;
}

/** The options of a new WebRouter. Why: the host gives the engine, the Tap and the callbacks. */
export interface WebRouterOptions {
  /** The audio engine. Without one, the router draws but routes nothing. */
  audio?: WebRouterAudio | null;
  /** The base URL (Uniform Resource Locator) of the Ward-Beck Audio Tap. */
  daemonUrl?: string;
  /** Called when the router wants another MXL flow shown (for example POD-33 engaged → the reference tone flow). */
  onFlowHint?: (flowId: string) => void;
  /** Called when the user clicks an MXL transmitter column: open that flow (XTM: the Transmitters tab). */
  onOpenFlow?: (flowId: string) => void;
  /** Called to open the receivers (the user clicked the stream name of channel 8). */
  onOpenReceivers?: () => void;
  /**
   * Called when a crosspoint on a Meter Input column is made: router input `input` now feeds the INPUT key `meter`
   * (1-4) of the meter. XTM: assigns that key and plays it.
   */
  onMeterInput?: (meter: number, input: number) => void;
  /**
   * Called when a receiver row (channel 8) is engaged: play the MXL flow `flowId` of the Tap (XTM: puts that flow on the
   * meters).
   */
  onPlayFlow?: (flowId: string) => void;
}

/** One input or output of the router. Why: INPUTS and OUTPUTS use this shape. */
export interface RouterChannel {
  tag: string;
  name: string;
  sub: string;
  pill: string;
}

/**
 * The side of the router in an M475A (the Speakers and Cue/HP: their grid columns are gone, their M475As choose the
 * input): the inputs of the router as INPUT keys, one at a time. When `level` / `muted` are given, the wheel and MUTE
 * are the router's too (the monitor level of the Speakers), not the Tap's.
 *
 * Why: Monitor.WBSps.ca draws the M475A with this link (monitorLinks).
 */
export interface RouterLink {
  inputs(): { row: number; label: string; ok: boolean }[];
  /** Gives the input on it (−1: none). */
  selected(): number;
  /** Puts `row` on it (−1: off). */
  select(row: number): void;
  level?(): number;
  setLevel?(level: number): void;
  muted?(): boolean;
  setMute?(muted: boolean): void;
  onChange(listener: () => void): () => void;
}
