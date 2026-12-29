/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The shared parts of the router: its inputs and outputs, the receivers, and the column and row numbers that the
 * modules (M498, the output modules, the receivers and their AMS-81s) agree on.
 *
 * Why a separate file: the module files and web-router.ts all use these numbers; one file keeps them the same.
 * Used by web-router.ts, m498.ts, rx8.ts, output-module.ts, receiver.ts, ams81.ts and the XTM (Ward-Beck XTM console), which reads MXL_FLOW.
 */

import { onState } from '../../src/state/statebase';
import { refill } from '../../src/modules/masking-tape';
import type { RouterChannel } from './types';

/**
 * The inputs of the router (the rows), channel 1 … channel 8.
 *
 * Why: the grid, the RX-8 screens, the API (Application Programming Interface) card and the XTM's INPUT captions show these names.
 */
export const INPUTS: RouterChannel[] = [
  { tag: 'CH 1', name: 'Soundcard In', sub: 'Mic / Line In', pill: 'mic' },
  { tag: 'CH 2', name: 'Browser Tab', sub: 'Shared tab audio (getDisplayMedia)', pill: 'sys' },
  // POD-33: one unit with four rear AES (Audio Engineering Society) outputs (one ENGAGE powers all four).
  { tag: 'CH 3', name: 'POD-33 REF 1', sub: 'POD-33 reference tone 1 (align to a loudness standard)', pill: 'pod' },
  { tag: 'CH 4', name: 'POD-33 REF 2', sub: 'POD-33 reference tone 2 (align to a loudness standard)', pill: 'pod' },
  { tag: 'CH 5', name: 'POD-33 REF 3', sub: 'POD-33 reference tone 3 (align to a loudness standard)', pill: 'pod' },
  { tag: 'CH 6', name: 'POD-33 REF 4', sub: 'POD-33 reference tone 4 (align to a loudness standard)', pill: 'pod' },
  { tag: 'CH 7', name: 'Bit Buddy', sub: 'M452S Bit Spitter', pill: 'abb' },
  // The receivers: the Tap joins the stream (RTP (Real-time Transport Protocol) from its SAP (Session Announcement Protocol) SDP (Session Description Protocol)) into its own MXL (Media eXchange Layer) ring. The name is RECEIVERS, the
  // name of the view (product review S5, XTM#59: it was "Network").
  { tag: 'CH 8', name: 'RECEIVERS', sub: 'AES67 / RAVENNA / SAP stream received by the TAP, folded to stereo by its AMS-81 (MXL flow wbs-network-ams81)', pill: 'net' },
  // Eight inputs (user, 2026-12-08: "this should also be 8 inputs", "but with 8 inputs total"). Channel 9 (MoIP) left the
  // router; its receiver slot stays in the Tap.
];

/**
 * The colours of the inputs: the resistor code 1 … 8 (user, 2026-12-08: "brown red orange yellow green blue violet grey").
 *
 * Why: the tag of an input, its wires and its lit key show this colour in each module.
 */
export const IN_COLOURS = ['#7b4a26', '#d32f2f', '#f57c00', '#fbc02d', '#2e9d44', '#1e6fd9', '#8e44c8', '#8d9196'];

/**
 * The receiver rows: the receiver slot in the Tap, the flow that the router plays and meters (the AMS-81 stereo
 * fold-down) and the full multichannel flow that it receives (the ring eye of the receivers tab).
 *
 * Why: the router, the receivers tab and the AMS-81 find a receiver by its row.
 */
export const RECEIVERS: Record<number, { slot: 'network' | 'moip'; flow: string; receive: string }> = {
  7: { slot: 'network', flow: 'wbs-network-ams81', receive: 'wbs-network-rx' },
};
/** Tells if `row` is a receiver row. Why: receiver rows have their own routing rules and screens. */
export const isReceiverRow = (row: number) => RECEIVERS[row] !== undefined;

/**
 * The outputs of the router (the columns), by what they are: the four INPUT keys of the meter (`MTR`), the sound card
 * outputs (hardware), the MXL flows in /dev/shm (X67) and the outputs of the router in the Tap (`RTR`).
 *
 * Why: the grid, the output modules, the API card and the other racks name the outputs from this list.
 */
export const OUTPUTS: RouterChannel[] = [
  // The four INPUT keys of the meter: one source each.
  { tag: 'MTR 1', name: 'Meter Input 1', sub: 'XTM-4 INPUT 1 button', pill: 'mtr' },
  { tag: 'MTR 2', name: 'Meter Input 2', sub: 'XTM-4 INPUT 2 button', pill: 'mtr' },
  { tag: 'MTR 3', name: 'Meter Input 3', sub: 'XTM-4 INPUT 3 button', pill: 'mtr' },
  { tag: 'MTR 4', name: 'Meter Input 4', sub: 'XTM-4 INPUT 4 button', pill: 'mtr' },
  { tag: 'HW 1', name: 'Monitor 1 / Speakers', sub: 'Sound card out (ALSA)', pill: 'hw' },
  { tag: 'HW 2', name: 'Studio Cue / HP', sub: 'Sound card out (control room listen)', pill: 'hw' },
  // The transmitters.
  { tag: 'X67-1', name: 'Repeater', sub: 'MXL flow wbs-flow-master-stereo, 5.1 (the routed mix, L R C LFE Ls Rs) → /dev/shm/mxl', pill: 'mxl' },
  { tag: 'X67-2', name: 'POD-33 1 kHz', sub: 'MXL flow POD-33-1kHz-Reference, 5.1 (the line-up on all six) → /dev/shm/mxl', pill: 'mxl' },
  { tag: 'X67-3', name: 'POD-33 400 / 100 Hz', sub: 'MXL flow wbs-flow-ref-tone-low, 5.1, 400 or 100 Hz on all six (click the name to switch) → /dev/shm/mxl', pill: 'mxl' },
  { tag: 'X67-4', name: 'Bit Spitter', sub: 'MXL flow wbs-flow-bit-spitter, 5.1 (all six) → /dev/shm/mxl', pill: 'mxl' },
  // Loop outputs: the stereo fold-downs of the receivers, sent on again.
  { tag: 'X67-5', name: 'Network loop out', sub: 'MXL flow wbs-network-ams81 (CH 8 RECEIVERS, its AMS-81: the mix on L / R, Lo/Ro passes 5.1) → AES67', pill: 'mxl' },
  { tag: 'X67-6', name: 'MoIP loop out', sub: 'MXL flow wbs-moip-ams81 (the MoIP receiver, off the router since CH 8 took the receivers; its AMS-81: the mix on L / R, Lo/Ro passes 5.1) → AES67', pill: 'mxl' },
  // The outputs of the router (user, 2026-12-06: "more outputs"): the apps/router of the Tap. Each has its MXL flow and
  // AES67 transmitter. The input goes in at its own sample index (0 samples late: "as close to 0 latency … the in to the out").
  ...Array.from({ length: 12 }, (_, outputIndex): RouterChannel => ({
    tag: `RTR ${outputIndex + 1}`, name: `Router Out ${outputIndex + 1}`, pill: 'mxl',
    sub: `MXL flow wbs-router-out-${outputIndex + 1}: the input routed to it, sample for sample at its own timestamp (0 latency) → AES67 .${191 + outputIndex}`,
  })),
];
/** The column of the first output of the router in the Tap (`RTR` 1 … `RTR` 12, /api/router; 11 and 12 since 2026-12-08). Why: the `RTR` columns start here. */
export const OUT_ROUTER = 12;
/** The number of `RTR` outputs. Why: the Tap has 12 router outputs. */
export const ROUTER_OUTPUTS = 12;
/** Tells if `column` is an `RTR` output. Why: `RTR` columns are sent to the Tap's /api/router. */
export const isRouterColumn = (column: number) => column >= OUT_ROUTER && column < OUT_ROUTER + ROUTER_OUTPUTS;
/**
 * The flow of the shared tab in the Tap (user, 2026-12-09: "i cant seem to route the browser to the other modules").
 *
 * Why: the page sends the audio of the shared tab while it is shared (tab-uplink.ts → /api/ingest/browser-tab), and the
 * router outputs take this flow.
 */
export const TAB_FLOW = 'wbs-flow-browser-tab';
/**
 * The RX-8 line that an input row plays, by row (user, 2026-12-09: `i want to be able to rx anything`): its AMS-81
 * fold, `wbs-rx<n>-ams81`, in place of the source of the row. This browser keeps it (wr.rowRx).
 *
 * Why: any input can receive a stream.
 */
export const ROW_RECEIVER: Record<number, number> = (() => { try { return JSON.parse(localStorage.getItem('wr.rowRx') || '{}'); } catch { return {}; } })();
onState((key) => key === 'wr.rowRx', () => refill(ROW_RECEIVER as Record<string, unknown>, 'wr.rowRx'));
/** Keeps ROW_RECEIVER in this browser. Why: the pick of the receiver line stays after a reload. */
export const saveRowReceiver = (): void => { try { localStorage.setItem('wr.rowRx', JSON.stringify(ROW_RECEIVER)); } catch { /* ignore */ } };
/**
 * Gives the MXL flow of an input row in the Tap (what a router output takes), or null (the sound card).
 *
 * Why: an `RTR` output can take only an input that is a flow in the Tap.
 */
export const ROW_FLOW = (row: number): string | null => ROW_RECEIVER[row] !== undefined ? `wbs-rx${ROW_RECEIVER[row] + 1}-ams81` :
  row === 0 ? 'wbs-flow-master-stereo' : row === IN_TAB ? TAB_FLOW : row <= 5 ? 'wbs-flow-ref-tone' : row === 6 ? 'wbs-flow-bit-spitter'
    : row === 7 ? 'wbs-network-ams81' : null;

/** The short names of the outputs. Why: small screens and tooltips use them. */
export const SHORT_OUT = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Speakers', 'Cue/HP', 'Repeater', '1 kHz', '400 Hz', 'Bit Spitter', 'Network out', 'MoIP out',
  ...Array.from({ length: 12 }, (_, outputIndex) => `Out ${outputIndex + 1}`)];

/**
 * The MXL flow of each transmitter column (X67-3 follows its 400 / 100 hertz switch).
 *
 * Why: it is exported, because other racks offer the outputs of the router by these flow names.
 */
export const MXL_FLOW: Record<number, string> = {
  6: 'wbs-flow-master-stereo',
  7: 'wbs-flow-ref-tone',
  8: 'wbs-flow-ref-tone-low', // 400 or 100 hertz (its switch).
  9: 'wbs-flow-bit-spitter',
  10: 'wbs-network-ams81',
  11: 'wbs-moip-ams81',
  ...Object.fromEntries(Array.from({ length: 12 }, (_, outputIndex) => [12 + outputIndex, `wbs-router-out-${outputIndex + 1}`])),
};

/** The first `RTR` column, for GRID_COLUMNS. Why: GRID_COLUMNS is made before the exports below it are used. */
const OUT_ROUTER_0 = 12;
/** The number of meter columns (0 … 3: Meter Input 1 … 4). Why: the first columns feed the meter. */
export const METERS = 4;
/** The width of a name screen: 16 characters (a longer name scrolls when its strip is selected). Why: the strips use it. */
export const NAME_COLUMNS = 16;
/** The width of the M498 screens: fewer, larger characters (user, 2026-12-05: "I want the text larger and easier to read"); a longer text scrolls. Why: the RX-8 screens use it. */
export const FAN_COLUMNS = 12;
/** The width of a channel label: 8 characters, yellow (user, 2026-12-05: "this is a label it should be larger 8 chars and yellow"). Why: the channel labels use it. */
export const CHANNEL_COLUMNS = 8;
/** The column of hardware output 1 (Speakers). Why: the router keeps the sound card off it, and the M475A chooses its input. */
export const OUT_SPEAKERS = 4;
/** The column of hardware output 2 (Cue/HP). Why: the M475A chooses its input. */
export const OUT_CUE = 5;
/**
 * The columns that the grid shows: sixteen modules, one output each, with its meter on top and one key for each input,
 * one lit (user, 2026-12-08: "16 buttons so 8 and 8", "X 2", "each module chooses one of those 8"). The first rack
 * is `MTR` 1 – 4 and `RTR` 1 – 4, the second `RTR` 5 – 12.
 *
 * Why: the fixed transmitters (X67-1 … 6) left the grid; they send their own source (the transmitters tab). The
 * Speakers (hardware output 1) and Cue/HP (hardware output 2) are chosen on their M475As (user, 2026-12-01: "it should go via the knobs in the
 * M475A"); their matrix columns stay below.
 */
export const GRID_COLUMNS = [0, 1, 2, 3, ...Array.from({ length: 12 }, (_, outputIndex) => OUT_ROUTER_0 + outputIndex)];
/** The columns of the two racks, eight each. Why: each rack draws its own eight output modules. */
export const RACK_COLUMNS: number[][] = [GRID_COLUMNS.slice(0, 8), GRID_COLUMNS.slice(8)];
/** Gives the side of an output in its module: always 'a' (each output has its own module, with the meter on top). Why: the output modules still ask it. */
export const PAIR_SIDE = (_column: number): 'a' | 'b' => 'a';
/** The column of X67-1 (Repeater). Why: a receiver of the Tap's own stream must not go out on it. */
export const OUT_REPEATER = 6;
/** The column of X67-2 (POD-33 1 kilohertz). Why: only a POD-33 row can feed it. */
export const OUT_POD33 = 7;
/** The column of X67-3 (POD-33 400 / 100 hertz, switchable). Why: only a POD-33 row can feed it. */
export const OUT_POD33_LOW = 8;
/** The column of X67-4 (Bit Spitter). Why: only the Bit Buddy row can feed it. */
export const OUT_BITS = 9;
/** The column of X67-5 (Network loop out). Why: only its own receiver can feed it. */
export const OUT_NET_LOOP = 10;
/** The column of X67-6 (MoIP loop out). Why: only its own receiver can feed it. */
export const OUT_MOIP_LOOP = 11;
/** The row of POD-33 reference 1; reference 2 … 4 are the next three rows. Why: the POD-33 rows have their own rules. */
export const IN_POD33 = 2;
/** The number of POD-33 outputs (reference 1 … 4). Why: the POD-33 rows and presets count to it. */
export const POD33_OUTPUTS = 4;
/** The row of the Bit Buddy (after the POD-33 rows). Why: only it can feed X67-4. */
export const IN_BITBUDDY = IN_POD33 + POD33_OUTPUTS;
/** The row of the browser tab (channel 2). Why: its flow is the shared tab. */
export const IN_TAB = 1;
/** The row of the sound card input (channel 1). Why: a loopback sound card must not feed hardware output 1 / hardware output 2. */
export const IN_SOUNDCARD = 0;
/** The channel names of each layout: 5.1, 7.1, 7.1.4 (Atmos bed); other counts by number. Why: the channel bars show them. */
export const SPEAKERS: Record<number, string[]> = {
  6: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs'],
  8: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs'],
  12: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltf', 'Rtf', 'Ltr', 'Rtr'],
};
/** Tells if `row` is a POD-33 row. Why: X67-2 and X67-3 take only these rows. */
export const isPod33Row = (row: number) => row >= IN_POD33 && row < IN_POD33 + POD33_OUTPUTS;
