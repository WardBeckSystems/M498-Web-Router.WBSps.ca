# Web Router

The Ward-Beck Systems **Web Router** (M498): the XTM's routing bucket, 8 inputs × 24 outputs, and its receivers.

Purpose on a job: pick what feeds each output, take streams off the network, and send flows to it.

| Inputs (rows) | Outputs (columns) |
|---|---|
| CH 1 Soundcard In · CH 2 Browser Tab · CH 3–6 POD-33 REF 1–4 · CH 7 Bit Buddy (ABS-1 Bit Spitter) · CH 8 RECEIVERS | MTR 1–4 (the meter's INPUT 1–4 keys) · HW 1 Speakers · HW 2 Cue/HP · MXL67-1 Repeater (5.1) · MXL67-2 POD-33 1 kHz (5.1) · MXL67-3 POD-33 400 / 100 Hz (5.1) · MXL67-4 Bit Spitter (5.1) · MXL67-5 Network loop out · MXL67-6 MoIP loop out · RTR 1–12 (the router outputs of the Tap, each an MXL flow and an AES67 transmitter) |

One input per output: a crosspoint replaces the output's source; OFF (under the output's last crosspoint) empties it, Ctrl+Z puts it back. Every crosspoint is a
button; one that cannot be made is a ghost (`canRoute()`). Without the TAP only CH 1 / CH 2 to the meters and
speakers remain (the other rows and columns are hidden). MXL67-2 / -3 take only a POD-33 row, MXL67-4 only the Bit Buddy, each loop out only its own receiver; a
loopback sound card input never feeds HW 1 / HW 2, a receiver on the TAP's own stream never goes out again.
HW 1 and HW 2 have no grid column: their M475As (Monitoring bucket, `monitorLinks()`) choose the input.

## Controls

Only modules (3U); each output module's two key columns are staggered 5 px up / 5 px down:

| Module | |
|---|---|
| **RX-8** + **MP8** (was M498), two modules | INPUTS: a two-line red dot-matrix screen per input, its name, then what feeds it (the device, the tab's title, the tone and level, the pattern, the stream; a longer one scrolls); the MP8's VUs in one column from screw to screw, each with the input's yellow alias on its bezel, its wire curving back to its row of crosspoints. A row whose stream has more than two channels shows a bar per channel (5.1 / 7.1 / 7.1.4 named by speaker). A failed receiver row goes red, the TAP's message its tooltip |
| Output modules | POD02, one output to a module (eight to a bucket): its VU at the top, below it one key for each input (one lit), then OFF. The MXL67 meters show a bar per channel of the flow they send. MXL67-3's name switches 400 / 100 Hz; an MXL67 tag opens its transmitter |
| **S482** audio monitor (was RX-1 … RX-16), with its AMS-81 | RECEIVERS, sixteen: a red picker of the stream, its yellow name, the eight-channel audio eye (1/2, 3/4, 5/6, 7/8 a quarter turn apart, 60 s a turn, 1/2 at the top at each minute; the host draws it), four presets A-D (tap to recall, hold to store: the stream of up to eight channels, the faders, CH ONs and pans), Lo/Ro, the pair keys, and CH 8 (the monitor on router CH 8). The AMS-81 beside it folds the eight channels to stereo, the flow `wbs-rx<n>-ams81`. Its lines keep the names RX 1 … RX 16 on the router and in the Tap |
| HW OUT | the hardware grid (`hw-outputs.ts`): TAP outputs and hardware inputs down, every sound card output across, each crosspoint a PipeWire loopback. Hidden in the bucket (every output has its M475A) |

Every VU has a green PHASE needle (L/R correlation). Click an input's strip or meter to play it on the meters.

**Receivers** (`mountReceivers()`, the XTM's receivers view): CH 8 Network and CH 9 MoIP. Each listens to one
stream: an announced AES67 / RAVENNA / SAP session, any MXL audio flow of any domain (grouped by domain, with the
writer's age; ● METER = on the meters, ⇄ ROUTED = the other receiver's; not the flows that go around the receivers,
`AROUND_RX` in `src/receiver.ts`: the M419's 13-channel 7.2.4, XTM #148), an address : port, or a pasted SDP. Its
eye (radar screen), then its **AMS-81** fold-down to stereo as four pair modules (1/2 … 7/8): a pan, a fader with its
channel's meter beside it, CH ON. Presets A–D (tap recalls, hold 0.7 s stores the stream, faders, CH ONs and pans)
and Lo/Ro. A fault shows as two lines of big yellow blinking dot matrix (`setDotAlarm`).

**Transmitters** (`Tx8`, the XTM's OUTPUTS → TRANSMITTERS view, first in its bucket; the Tap page bucket has one): the
**TX-8**, eight AES67 transmitters of the Tap on one module, in the Tap's order (`by_id`); more transmitters, another
TX-8. Each line is its name on two rows of red dot matrix with a latching key beside it; green, screen and key, while it
sends (`GET /api/aes67`, read each second while it shows). A push sends `POST /api/aes67 {flow_id, enabled}`; the key
waits for the answer. A transmitter that the install profile refuses (409, or its "refused by …" error), or a push the
Tap did not answer, shows the yellow dot alarm on its line.

**The Tap's state** (the XTM's SETTINGS, side by side under the TEST MODE key; the Tap page bucket). Two faces,
both M498, the number of this repo; the name at the foot tells them apart:

- **Sound server** (`SoundFace`, `GET /api/sound`, read each 5 s through the XTM's `src/core/sound-status.ts`, the
  same read as the NO SOUND prompt). The red screen shows `CLIENTS 23/64`. Lamps: CONNECTED (green), NEAR LIMIT
  (yellow), OTHER TAPS (yellow; the count is in its tooltip). When `ok` is false, the screen shows the yellow alarm
  NO SOUND with the reason in its tooltip. The fix commands stay in the NO SOUND prompt; the face shows state only.
- **Profile** (`ProfileFace`, `GET /api/profile` and `GET /api/version`, read each 5 s while it shows). The red
  screen shows the profile (row 1) and the Tap's version (row 2). Lamps: RECEIVE, TRANSMIT, ANNOUNCE (green when the
  profile allows them), LOOPBACK (yellow: the Tap answers only this machine), TEST MODE (green). The keys LISTEN,
  LOCAL, FULL, LAB send `POST /api/profile {profile}`; the key of the profile in use is lit. The Tap takes a push only
  from this machine. A refusal shows the alarm REFUSED, no answer NOT SENT, and a change that needs a new start of
  the Tap RESTART TAP.

Rest the pointer on any control for its API call (the XTM's API card); a crosspoint in the page gives its console
call, e.g. `xtmWebRouter.toggleCrosspoint(row, col)`.

## Files

| File | Job |
|---|---|
| `src/web-router.ts` | The `WebRouter` class: the grid and its wires, the routing, the state of the receivers and the AMS-81s, the POD-33 / Bit Buddy state, the metering, the poll of the Tap. It calls the module files |
| `src/presets.ts` | The routing presets (`broadcast`, `pod33`, `bitbuddy`, `all`) and `cloneMatrix` |
| `src/m498.ts` | **RX-8 + MP8** INPUTS (two modules): the screen and meter of each input, line 2 of its screen, the screens spread to their VUs |
| `src/output-module.ts` | An **output module**: its meter, tag and name, head and foot, OFF, the crosspoints |
| `src/receiver.ts` | The module of a **receiver** (presets, stream picker, stream entered by hand, eye, pair keys) and the list of its picker |
| `src/rx8.ts` | The **RX-8** and the S482 audio monitors RX 1 … RX 16: the stream and the yellow alias of each line, its fold-down and transmitter in the Tap |
| `src/tx8.ts` | The **TX-8**: eight AES67 transmitters to a module, their lamps (`/api/aes67`), their on / off keys and their alarms |
| `src/sound-face.ts` | The **sound-server face**: the clients of the sound server, its lamps and the NO SOUND alarm (`/api/sound`) |
| `src/profile-face.ts` | The **Profile face**: the install profile, its gate lamps, the version and the profile keys (`/api/profile`) |
| `src/ams81.ts` | The **AMS-81** pair modules: P&G fader, Elma pan knob, CH ON; their keys and mix, their API card |
| `src/hw-outputs.ts` | **HW OUT**: the module and its grid (`/api/hw`) |
| `src/tab-uplink.ts` | Sends the shared browser tab to the Tap as the flow `wbs-flow-browser-tab` |
| `src/kit.ts` | Shared data: `INPUTS`, `OUTPUTS`, `RECEIVERS`, `MXL_FLOW`, the row and column numbers that the modules agree on |
| `src/vu-meter.ts` | The strip VU (L black, R red, PHASE green), or the meter art of the host in miniature |
| `src/types.ts` | `WebRouterAudio`, `WebRouterOptions`, `Pod33Config`, `BitBuddyConfig`, `RouterLink`, `BrowserTabInfo` |
| `src/web-router.css` | The layout; the theme rules are in the XTM `css/themes/<theme>.css` |
| `src/index.ts` | Exports `WebRouter`, `INPUTS`, `OUTPUTS`, `RECEIVERS`, `MXL_FLOW` (other buckets offer the router outputs by these flow names), the VU helpers, the TX-8 (`Tx8`, `tx8Module`, `TX8`) and the Tap faces (`SoundFace`, `ProfileFace`) |
| `demo/main.ts`, `index.html` | A standalone demo (`npm run dev`): a logging stub engine and a sine-wobble level source |

Other module repositories do not import these files directly. They use the shell re-exports in the XTM:
`src/modules/tab-uplink.ts` (`TabUplink`, `sharedTabUplink`, `TAB_PATH`, `BrowserTabInfo`),
`src/modules/router-flows.ts` (`OUTPUTS`, `MXL_FLOW`, `RouterLink`), `src/modules/elma-knob.ts` (`ELMA_KNOB`) and
`src/meters/meter-art.ts` (`MeterArt`).

## Use

```ts
import { WebRouter } from './WebRouter/src';
import './WebRouter/src/web-router.css';

const router = new WebRouter(document.getElementById('routingStage')!, {
  audio,                                  // engine implementing WebRouterAudio
  daemonUrl: 'http://localhost:8467',     // the Ward-Beck Audio Tap (default)
  onFlowHint, onOpenFlow, onOpenReceivers, onMeterInput, onPlayFlow, meterArt,
}).mount();
router.mountReceivers(receiversEl, drawEye, meters);
new MonitorView(el, { links: router.monitorLinks() });

// every animation frame:
router.render({ vuDb: [left, right], phaseCorrelation });
```

`render()` and the receivers' meters and eyes run only while on screen.

Public: `mount()`, `mountReceivers()`, `mountHardware()`, `monitorLinks()`, `render()`, `refresh()`,
`toggleCrosspoint(row, col)`, `canRoute()`, `selectInput(i)`, `markInput(i)`, `routeToSpeakers(i)`,
`setMeterInputs()`, `applyPreset(name)` (`broadcast`, `pod33`, `bitbuddy`, `all`), `setSpeakerLevel(v)`,
`setSoundCard(id)`, `setReceiver(row, stream)`, `setPod33(on)`, `setPod33Config()`, `setPod33Output(n, patch)`,
`playPod33Output(n)`, `refToneMeter(host, n)`, `setBitBuddy(on)`, `setBitBuddyConfig()`, `setBitBuddyFile()`,
`transmitterNames()`, `routedFrom()`, `onChange(cb)`, `setAudio()`, `destroy()`.

The router imports three helpers from the XTM (`src/views/xtm/lib/dot-name.ts`, `src/app/api-hover.ts`,
`src/modules/visible-loop.ts`), so it builds only as the XTM's submodule.

## Audio Tap endpoints

The [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) (Rust) does the audio. Without it
the router is the tab and the sound card only.

| Endpoint | |
|---|---|
| `GET` / `POST /api/bitbuddy`, `POST /api/bitbuddy/file` | the one shared Bit Buddy (polled every 1.5 s) and its looped file |
| `POST /api/test_tone` | the POD-33 output being played |
| `POST /api/mxl/low_tone` | MXL67-3 at 400 or 100 Hz |
| `GET` / `POST /api/aes67` | the transmitters; their names and `routed_from` (SDP `i=`) follow what is routed into them |
| `GET /api/aoip/multicast`, `GET /api/status` | the streams a receiver can pick: SAP sessions, every MXL audio flow |
| `GET` / `POST /api/receiver`, `GET` / `POST /api/ams81` | the two receivers and their AMS-81s |
| `GET /api/testpoint` | what is on the meters |
| `GET /api/mxl/rings?bins=60` | each input's and output's own level, every channel |
| `POST /api/force_speakers` | `routeToSpeakers()` |
| `GET` / `POST /api/hw` | the HW OUT grid |

## Used by

- [XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca): the `WebRouter/` submodule, the **routing** view
  in the footer's OUTPUTS drop-up and the **receivers** view in INPUTS.

Test procedure and link check: [TEST.md](TEST.md).

---

© 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the [Apache License 2.0](LICENSE). Ward-Beck Systems is a trademark ([Ward-Beck.ca](https://ward-beck.ca)).
