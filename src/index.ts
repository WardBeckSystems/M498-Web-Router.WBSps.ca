/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The public entry of the Web Router: the WebRouter class, its names of inputs, outputs and flows, its types and the
 * VU (Volume Unit) helpers. Import web-router.css one time beside it.
 *
 * Why: the XTM (src/app.ts and others) and the shell (src/modules/tab-uplink.ts, src/modules/elma-knob.ts) import the
 * router from one place.
 */
export { WebRouter, INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW } from './web-router';
export type { ReceiverStream } from './web-router';
export type { MeterArt } from './vu-meter';
export * from './types';
export { vuDecibelsToAngle as vuDbToAngle, renderArtMeterPair, renderMeterPair, artTemplate, PIVOT_LEFT as PIVOT_L, PIVOT_VERTICAL as PIVOT_Y } from './vu-meter';
// The TX-8: the Tap's AES67 transmitters, eight to a module (the TRANSMITTERS view and the Tap page rack).
export { Transmit8 as Tx8, transmit8Module as tx8Module, TX8 } from './tx8';
export type { Transmit8Flow as Tx8Flow, Transmit8Options as Tx8Options } from './tx8';
// The sound-server face and the Profile face (the Tap's state: SETTINGS and the Tap page rack, Tap installs item 17)
// are not exported here: import './sound-face' and './profile-face' themselves. Why: the XTM (Ward-Beck XTM console) loads them on first use
// with import() (src/app/tap-faces.ts); an export from this entry would keep them in the XTM's launch JavaScript.
export type { SoundView } from './sound-face';
export type { ProfileStatus, ProfileView } from './profile-face';
