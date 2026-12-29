/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router: the storage keys, flow names and limits that the parts of the router share.
 *
 * Why: more than one part reads them.
 * Acronyms: XTM (Ward-Beck XTM console), MXL (Media eXchange Layer).
 */

import type { BitBuddySettings } from '../types';

/** The receivers tab's one AMS-81: channel 8 (Network) */
export const RECEIVER_AMS_ROW = 7;
/** The most route changes that undo keeps. Why: enough for one patching session, and the list cannot grow without end. */
export const UNDO_STEPS = 20;
/**
 * The localStorage key of the aliases of the M498 inputs (src/app/input-assign.ts reads the same key).
 *
 * Why: the M498 inputs and the INPUT captions of the XTM read the same key.
 */
export const IN_ALIAS_KEY = 'wr.inAlias';
/**
 * The frequencies that a POD-33 reference can play from its selector, hertz (0 = silence).
 *
 * Why: the POD-33 reference selector offers these.
 */
export const POD_FREQUENCIES = [1000, 400, 100, 10000, 0];
/** The patterns of the Bit Spitter on its selector. Why: the Bit Spitter selector offers these. */
export const BIT_PATTERNS: [BitBuddySettings['pattern'], string][] = [['sweep', 'Sweep 20-20k'], ['tone', 'Tone'], ['pink', 'Pink noise'], ['white', 'White noise'], ['brown', 'Brown noise'], ['walk1s', 'Walking 1s'], ['prbs', 'PRBS'], ['minmax', 'Min / max'], ['file', 'File']];
/** The MXL flow of the master bus of the Tap. Why: the meters read this flow when no generator plays. */
export const FLOW_MASTER = 'wbs-flow-master-stereo';
/** The MXL flow of reference 1 of the POD-33. Why: reference 1 sends on this flow. */
export const FLOW_TONE = 'wbs-flow-ref-tone';
/**
 * Gives the flow of reference n in the Tap (reference 1 wbs-flow-ref-tone, reference 2 … 4 wbs-flow-ref-tone-2 … -4).
 *
 * Why: each reference has its own flow.
 */
export const referenceFlow = (referenceIndex: number) => (referenceIndex ? `${FLOW_TONE}-${referenceIndex + 1}` : FLOW_TONE);
/** The localStorage key of the on / off state of the references. Why: the references stay on or off after a reload. */
export const POD_ON_KEY = 'wr.pod33.on';
/** The MXL flow of the Bit Spitter. Why: the meters read this flow while the Bit Spitter plays. */
export const FLOW_BITS = 'wbs-flow-bit-spitter';
