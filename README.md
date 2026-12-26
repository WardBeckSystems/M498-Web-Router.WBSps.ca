# Web Router

<!-- made:top -->
| Module | What it does | Live module | Archive document | Core code |
|---|---|---|---|---|
| **RX-8 Router Inputs** | THE EIGHT INPUTS OF THE ROUTER | [#routing](https://xtm.wbsps.ca/#routing) | new; from [M498](https://github.com/WardBeckSystems/MODULES.ROUTING.M498-Stereo-Selector) | [src](https://github.com/WardBeckSystems/M498-Web-Router.WBSps.ca/tree/main/src) |
| **MP8 Router Input Meters** | THE LEVELS OF THE EIGHT INPUTS | [#routing](https://xtm.wbsps.ca/#routing) | new; from [M498](https://github.com/WardBeckSystems/MODULES.ROUTING.M498-Stereo-Selector) | [src](https://github.com/WardBeckSystems/M498-Web-Router.WBSps.ca/tree/main/src) |
| **POD02 Router Output** | ONE OUTPUT: PICK ONE OF EIGHT INPUTS | [#routing](https://xtm.wbsps.ca/#routing) | new; from [POD2](https://github.com/WardBeckSystems/PRODUCTS.PODS/tree/main/POD2) | [wbs-router](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/router/src) |
| **POD02 Router Meter Output** | ONE INPUT KEY OF THE METER | [#routing](https://xtm.wbsps.ca/#routing) | new; from [POD2](https://github.com/WardBeckSystems/PRODUCTS.PODS/tree/main/POD2) | [src](https://github.com/WardBeckSystems/M498-Web-Router.WBSps.ca/tree/main/src) |
| **S482 Audio Monitor** | ONE STREAM, FOUR PRESETS, A STEREO MIX | [#receivers](https://xtm.wbsps.ca/#receivers) | new module | [wbs-receivers](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/receivers/src) |
| **AMS-81 Stereo Fold-Down** | TWO CHANNELS OF THE STEREO MIX | [#receivers](https://xtm.wbsps.ca/#receivers) | [AMS8-1](https://github.com/WardBeckSystems/PRODUCTS.AMS/tree/main/AMS8-1) | [wbs-receivers](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/receivers/src) |
| **TX-8 AES67 Transmitters** | EIGHT NETWORK TRANSMITTERS, ON AND OFF | [#mxl](https://xtm.wbsps.ca/#mxl) | new module | [wbs-aes67](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/aes67/src) |
| **M498 Sound Server** | THE STATE OF THE COMPUTER'S SOUND SERVER | [#settings](https://xtm.wbsps.ca/#settings) | new; from [M498](https://github.com/WardBeckSystems/MODULES.ROUTING.M498-Stereo-Selector) | [wbs-diagnostics](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/diagnostics/src) |
| **M498 Install Profile** | WHAT THE TAP MAY RECEIVE AND SEND | [#settings](https://xtm.wbsps.ca/#settings) | new; from [M498](https://github.com/WardBeckSystems/MODULES.ROUTING.M498-Stereo-Selector) | [wbs-setup](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/setup/src) |
| **M488 McCurdy SA141 Reel Tape Switcher** | CART, TAPE OR AN INPUT TO PROGRAMME | [#routing](https://xtm.wbsps.ca/#routing) | new module | [src/sa141.ts](https://github.com/WardBeckSystems/M498-Web-Router.WBSps.ca/blob/main/src/sa141.ts) |
<!-- /made:top -->

The Ward-Beck Systems **Web Router** (M498): the XTM's routing bucket, 8 inputs × 24 outputs, and its receivers.

Purpose on a job: pick what feeds each output, take streams off the network, and send flows to it.

| Inputs (rows) | Outputs (columns) |
|---|---|
| CH 1 Soundcard In · CH 2 Browser Tab · CH 3–6 POD-33 REF 1–4 · CH 7 Bit Buddy (M452S Bit Spitter) · CH 8 RECEIVERS | MTR 1–4 (the meter's INPUT 1–4 keys) · HW 1 Speakers · HW 2 Cue/HP · X67-1 Repeater (5.1) · X67-2 POD-33 1 kHz (5.1) · X67-3 POD-33 400 / 100 Hz (5.1) · X67-4 Bit Spitter (5.1) · X67-5 Network loop out · X67-6 MoIP loop out · RTR 1–12 (the router outputs of the Tap, each an MXL flow and an AES67 transmitter) |

One input per output: a crosspoint replaces the output's source; OFF (under the output's last crosspoint) empties it. A line at the foot of the window names each route change and has an UNDO key; the key or Ctrl+Z takes back the last 20 changes, one at a time. Every crosspoint is a
button; one that cannot be made is a ghost (`canRoute()`). Without the TAP only CH 1 / CH 2 to the meters and
speakers remain (the other rows and columns are hidden). X67-2 / -3 take only a POD-33 row, X67-4 only the Bit Buddy, each loop out only its own receiver; a
loopback sound card input never feeds HW 1 / HW 2, a receiver on the TAP's own stream never goes out again.
HW 1 and HW 2 have no grid column: their M475As (Monitoring bucket, `monitorLinks()`) choose the input.

## Front

<!-- made:front -->
<img src="docs/front.png" alt="The front of the RX-8 Router Inputs" height="420">
<img src="docs/front-mp8.png" alt="The front of the MP8 Router Input Meters" height="420">
<img src="docs/front-pod02-router-output.png" alt="The front of the POD02 Router Output" height="420">
<img src="docs/front-pod02-meter-input.png" alt="The front of the POD02 Router Meter Output" height="420">
<img src="docs/front-s482.png" alt="The front of the S482 Audio Monitor" height="420">
<img src="docs/front-ams-81.png" alt="The front of the AMS-81 Stereo Fold-Down" height="420">
<img src="docs/front-tx-8.png" alt="The front of the TX-8 AES67 Transmitters" height="420">
<img src="docs/front-m498-sound-server.png" alt="The front of the M498 Sound Server" height="420">
<img src="docs/front-m498-profile.png" alt="The front of the M498 Install Profile" height="420">
<!-- /made:front -->

## In its bucket

<!-- made:bucket -->
<img src="docs/bucket.png" alt="The whole bucket: ROUTING in the XTM" width="100%">
<!-- /made:bucket -->

## Its board

<!-- made:board -->
Hold the model number RX-8 for 0.6 s: the board opens.

<img src="docs/pcb.png" alt="The board: IN, GUIDE, CIRCUIT, SETTINGS, OUT" width="100%">
<!-- /made:board -->

## How to use

<!-- made:use -->
Open the XTM at [#routing](https://xtm.wbsps.ca/#routing), [#receivers](https://xtm.wbsps.ca/#receivers), [#mxl](https://xtm.wbsps.ca/#mxl) and [#settings](https://xtm.wbsps.ca/#settings). The [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) must run on the same computer.

**RX-8 Router Inputs**

1. PICK what feeds an input on its screen.
2. PUSH a key in its row to route.
3. PUSH its meter to hear it.
4. WATCH its wire run to the output meter.

**MP8 Router Input Meters**

1. PICK what feeds each input, at the left.
2. PUSH a meter to hear its input.
3. WATCH the green needle: left and right agree.
4. WATCH the other needles move with the sound.

**POD02 Router Output**

1. PICK a column. Each one is an output.
2. PUSH a key: its row is the source.
3. PUSH a grey key: the back-up when silent.
4. PUSH OFF to empty the output.
5. WATCH the meter show what goes out.

**POD02 Router Meter Output**

1. PICK a column. Each one feeds the meter.
2. PUSH a key: its row is the source.
3. PUSH a grey key: the back-up when silent.
4. PUSH OFF to empty the output.
5. WATCH the meter show what goes out.

**S482 Audio Monitor**

1. PICK the stream at the red screen.
2. PUSH the screen under it to name it.
3. SET the faders of the AMS-81 beside it.
4. HOLD A to store it all.
5. PUSH A to bring it all back.
6. PUSH CH 8 to feed the router.
7. WATCH the eye draw the sound.

**AMS-81 Stereo Fold-Down**

1. PICK a stream on the module beside it.
2. PUSH the round red key until it lights.
3. SET the fader. 15 is unity.
4. TURN the knob toward L or R.
5. WATCH the meter beside the fader.

**TX-8 AES67 Transmitters**

1. PICK a line. Each one is a transmitter.
2. PUSH its key to send.
3. PUSH a lit key to stop.
4. WATCH the line. Green: it sends.

**M498 Sound Server**

1. WATCH CONNECTED. Green: the Tap has sound.
2. WATCH NEAR LIMIT. Yellow: it is almost full.
3. WATCH OTHER TAPS. Yellow: another one runs.

**M498 Install Profile**

1. WATCH the lit key: the profile now.
2. PUSH one: LISTEN, LOCAL or FULL.
3. WATCH TRANSMIT. Green: the Tap may send.

**M488 McCurdy SA141 Reel Tape Switcher**

1. PICK a flow at INPUT SEL.
2. PICK the line output at the foot.
3. TURN SOURCE SEL. to INPUT SEL.
4. PUSH 1 at OUTPUT SEL.
5. LISTEN: turn MON. GAIN up.
<!-- /made:use -->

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
`setSoundCard(id)`, `setReceiver(row, stream)`, `setPod33(on)`, `setPod33Configuration()`, `setPod33Output(n, patch)`,
`playPod33Output(n)`, `refToneMeter(host, n)`, `setBitBuddy(on)`, `setBitBuddyConfiguration()`, `setBitBuddyFile()`,
`transmitterNames()`, `routedFrom()`, `onChange(cb)`, `setAudio()`, `destroy()`.

The router imports three helpers from the XTM (`src/views/xtm/lib/dot-name.ts`, `src/app/api-hover.ts`,
`src/modules/visible-loop.ts`), so it builds only as the XTM's submodule.

## Controls

Only modules (3U); each output module's two key columns are staggered 5 px up / 5 px down:

| Module | |
|---|---|
| **RX-8** + **MP8** (was M498), two modules | INPUTS: a two-line red dot-matrix screen per input, its name, then what feeds it (the device, the tab's title, the tone and level, the pattern, the stream; a longer one scrolls); the MP8's VUs in one column from screw to screw, each with the input's yellow alias on its bezel, its wire curving back to its row of crosspoints. A row whose stream has more than two channels shows a bar per channel (5.1 / 7.1 / 7.1.4 named by speaker). A failed receiver row goes red, the TAP's message its tooltip |
| Output modules | POD02, one output to a module (eight to a bucket): its VU at the top, below it one key for each input (one lit), then OFF. The X67 meters show a bar per channel of the flow they send. X67-3's name switches 400 / 100 Hz; an X67 tag opens its transmitter |
| **S482** audio monitor (was RX-1 … RX-16), with its AMS-81 | RECEIVERS, sixteen: a red picker of the stream, its yellow name, the eight-channel audio flux capacitor (1/2, 3/4, 5/6, 7/8 a quarter turn apart, 60 s a turn, 1/2 at the top at each minute; the host draws it), four presets A-D (tap to recall, hold to store: the stream of up to eight channels, the faders, CH ONs and pans), Lo/Ro, the pair keys, and CH 8 (the monitor on router CH 8). The AMS-81 beside it folds the eight channels to stereo, the flow `wbs-rx<n>-ams81`. Its lines keep the names RX 1 … RX 16 on the router and in the Tap |
| **M488** McCurdy SA141 reel tape switcher (`sa141.ts`, after the router modules) | Selects one source for programme: INPUT SEL. (20 positions), CART. or TAPE. You pick a flow of the Tap for each. OUTPUT SEL. sends it to line 1 or line 2, which is one of the router outputs 1 … 12 (`POST /api/router {out, inputs, gain_decibels}`). The TELCO key is the changeover of the McCurdy 1977 block diagram: lit, the TAPE input goes out to the telephone line (the router output picked at the TELCO legend) and no longer to the selector's TAPE position. PGM GAIN is the gain of the line output and of the monitor (with an Audio Tap whose router has no gain: the monitor only); MON. GAIN is the monitor's level. This browser keeps the settings. |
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

## Ins and outs

<!-- made:io -->
| Module |  | Flow | Channels | Rate |
|---|---|---|---|---|
| POD02 | in | the MXL flow that you pick | 1, 6 | – |
| POD02 | out | `wbs-router-out-<n>` | 1, 6 | – |
| TX-8 | in | the MXL flow that you pick, `wbs-flow-master-stereo`, `wbs-flow-ref-tone-low`, `wbs-flow-bit-spitter`, `wbs-network-ams81`, `wbs-moip-ams81`, `wbs-flow-bit-spitter-<n>`, `wbs-flow-bit-spitter-<n>-44k1`, `wbs-flow-bit-spitter-<n>-88k2`, … 57 more | 1, 2, 3, 4, 5, 6, 8, 13, 16 | – |
| M488 | in | the MXL flow that you pick | 1, 6 | – |
| M488 | out | `wbs-router-out-<n>` | 1, 6 | – |
<!-- /made:io -->

## API

<!-- made:api -->
The Tap answers on `http://localhost:8467`. The answers below are from a Tap with no settings, cut where "…" stands. Send a body with `curl -s localhost:8467/<route> -d '<body>'`. The plugin `router` of the Tap answers here; its code is not in this repo.

**`GET /api/router`**

```json
{
  "outputs": [
    {
      "out": 1,
      "flow": "wbs-router-out-1",
      "label": "ROUTER OUT 1",
      "kind": "out",
      "n": 1,
      "…": "4 more keys"
    },
    "… 147 more"
  ],
  "tick_ms": 1,
  "latency_samples": 0
}
```

**`POST /api/router`**. The answer is the new state, as `GET` gives it.

```jsonc
{"out":1,"inputs":["wbs-flow-ref-tone"]}
```

The plugin `receivers` of the Tap answers here; its code is not in this repo.

<details>
<summary>The routes of <code>receivers</code> (3)</summary>

**`GET /api/testpoint`**

```json
{ "active": false, "point": null }
```

**`POST /api/testpoint`**. The answer is the new state, as `GET` gives it.

```jsonc
{"stop":true}
```

**`GET /api/receiver`**

```json
{
  "network": {
    "active": false,
    "flow_id": "wbs-network-rx",
    "fold_flow_id": "wbs-network-ams81",
    "ams81": "1/2",
    "point": null
  },
  "moip": {
    "active": false,
    "flow_id": "wbs-moip-rx",
    "fold_flow_id": "wbs-moip-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx1": {
    "active": false,
    "flow_id": "wbs-rx1",
    "fold_flow_id": "wbs-rx1-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx2": {
    "active": false,
    "flow_id": "wbs-rx2",
    "fold_flow_id": "wbs-rx2-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx3": {
    "active": false,
    "flow_id": "wbs-rx3",
    "fold_flow_id": "wbs-rx3-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx4": {
    "active": false,
    "flow_id": "wbs-rx4",
    "fold_flow_id": "wbs-rx4-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx5": {
    "active": false,
    "flow_id": "wbs-rx5",
    "fold_flow_id": "wbs-rx5-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx6": {
    "active": false,
    "flow_id": "wbs-rx6",
    "fold_flow_id": "wbs-rx6-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx7": {
    "active": false,
    "flow_id": "wbs-rx7",
    "fold_flow_id": "wbs-rx7-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx8": {
    "active": false,
    "flow_id": "wbs-rx8",
    "fold_flow_id": "wbs-rx8-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx9": {
    "active": false,
    "flow_id": "wbs-rx9",
    "fold_flow_id": "wbs-rx9-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx10": {
    "active": false,
    "flow_id": "wbs-rx10",
    "fold_flow_id": "wbs-rx10-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx11": {
    "active": false,
    "flow_id": "wbs-rx11",
    "fold_flow_id": "wbs-rx11-ams81",
    "ams81": "1/2",
    "point": null
  },
  "rx12": {
    "active": false,
    "flow_id": "wbs-rx12",
    "fold_flow_id": "wbs-rx12-ams81",
    "ams81": "1/2",
    "point": null
  },
  "…": "4 more keys"
}
```

**`POST /api/receiver`**. The answer is the new state, as `GET` gives it.

```jsonc
{"slot":"rx1","kind":"mxl","ref":"wbs-flow-ref-tone"}
{"slot":"rx1","stop":true}
```

**`GET /api/ams81`**

```json
{
  "network": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-network-ams81"
  },
  "moip": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-moip-ams81"
  },
  "rx1": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx1-ams81"
  },
  "rx2": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx2-ams81"
  },
  "rx3": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx3-ams81"
  },
  "rx4": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx4-ams81"
  },
  "rx5": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx5-ams81"
  },
  "rx6": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx6-ams81"
  },
  "rx7": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx7-ams81"
  },
  "rx8": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx8-ams81"
  },
  "rx9": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx9-ams81"
  },
  "rx10": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx10-ams81"
  },
  "rx11": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx11-ams81"
  },
  "rx12": {
    "select": "1/2",
    "presets": {
      "A": { "…": "2 keys" },
      "B": { "…": "2 keys" },
      "C": { "…": "2 keys" },
      "D": { "…": "2 keys" },
      "1/2": { "…": "2 keys" },
      "…": "3 more keys"
    },
    "streams": {},
    "flow_id": "wbs-rx12-ams81"
  },
  "…": "4 more keys"
}
```

**`POST /api/ams81`**. The answer is the new state, as `GET` gives it.

```jsonc
{"slot":"rx1","select":"LoRo"}
```

</details>

The plugin `aes67` of the Tap answers here; its code is not in this repo.

**`GET /api/aes67`**

```json
{
  "ptp_leader": null,
  "sap_group": "239.255.255.255:9875",
  "dry_run": false,
  "refused": null,
  "announce": false,
  "sap": true,
  "rtsp_port": null,
  "ipmxl": {
    "engine": "ipMXL-67-30-gst",
    "available": true,
    "gstreamer": { "launch": "/usr/bin/gst-launch-1.0", "version": "1.24.2", "missing": [] },
    "install": null
  },
  "transmitters": [
    {
      "flow_id": "wbs-flow-master-stereo",
      "label": "Master Bus",
      "loop_out": false,
      "bit_spitter_set": false,
      "batch": false,
      "…": "30 more keys"
    },
    "… 167 more"
  ]
}
```

**`POST /api/aes67`**. The answer is the new state, as `GET` gives it.

```jsonc
{"flow_id":"wbs-flow-ref-tone","enabled":true}
{"flow_id":"wbs-flow-ref-tone","enabled":false}
```

**`GET /api/batch`**

```json
{
  "active": false,
  "running": false,
  "dry_run": false,
  "refused": null,
  "flows": [
    {
      "flow_id": "wbs-flow-batch-239-255",
      "name": "Batch 239.255 local",
      "multicast_ip": "239.255.20.1",
      "channels": 2,
      "sample_rate": 48000,
      "…": "5 more keys"
    },
    "… 13 more"
  ]
}
```

**`POST /api/batch`**. The answer is the new state, as `GET` gives it.

```jsonc
{"active":false}
```
<!-- /made:api -->

## Hooks and handles

<!-- made:hooks -->
### DSP and engine

Crate [`wbs-router`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/router/src)

| Public item | What it does |
|---|---|
| `fn mix_block(inputs: &[Vec<Vec<f32>>], width: usize, n: usize) -> Vec<Vec<f64>>` | Adds one block of each input into an output `width` channels wide and `n` samples long. - `inputs[k][c]`: channel `c` of input `k` (planar). - An input … |
| `fn mix_into(inputs: &[Vec<Vec<f32>>], width: usize, n: usize, buf: &mut Vec<Vec<f64>>)` | Adds like `mix_block`, into `buf` (kept from pass to pass): `width` channels of `n` zeros, then each input. |
| `fn plug()` | Plugs the router into the host, offers the router service and the path step, and starts the router after 3 s. |
| `const OUTS: usize = 12` | The number of outputs of the router. |
| `const TICK_MS: u64 = 1` | The time between two passes of the worker, in milliseconds. |
| `const INS_CH: usize = 128` | The number of channel insert returns: one for each FADERS strip (128; 25 … 128 are the user's own, user 2026-12-12 and 2026-12-13: "Make the console 128 channels wide"). |
| `const INS_SG: usize = 8` | The number of sub-group insert returns: one for each M473 sub-group. |
| `const DESTS: usize = OUTS + INS_CH + INS_SG` | The number of destinations: the twelve outputs, then the insert returns. |
| `fn dest_kind(n: usize) -> (&'static str, usize)` | Gives the kind of destination `n` (from 1): ("out", n), ("ins_ch", strip) or ("ins_sg", group). |
| `fn out_id(n: usize) -> String` | Gives the flow ID of destination `n` (from 1). |
| `fn status() -> Value` | Gives GET /api/router: each destination with its route, width, levels and error. |
| `fn devices() -> Vec<wbs_plugin::Device>` | Gives the devices of the router: the twelve outputs (RTR 1 … 12, kind "router-output"), and each insert return while something is routed to it (kind "insert-return"). |
| `fn post(d: &Map<String, Value>) -> Result<Value, String>` | Applies POST /api/router: the whole input list, one crosspoint or a label, for an output or an insert return. |
| `fn start()` | Starts the router one time: it restores router.json and starts the worker. |

Crate [`wbs-receivers`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/receivers/src)

<details>
<summary>62 public items</summary>

| Public item | What it does |
|---|---|
| `const CHANNELS: usize = 8` (`ams81`) | The number of input channels of a fold-down. |
| `const LOOP_CHANNELS: usize = 6` (`ams81`) | The number of channels of the loop out (5.1: L R C LFE Ls Rs). |
| `const GAIN_MIN: f64 = -15.0` (`ams81`) | The lowest gain in dB. |
| `const GAIN_MAX: f64 = 15.0` (`ams81`) | The highest gain in dB. |
| `enum Select` (`ams81`) | What the fold-down plays. |
| `type Mix = [[Option<f64>; CHANNELS]; 2]` (`ams81`) | One mix: for each side, a gain in dB for each channel (None = off). |
| `struct Ams81` (`ams81`) | The settings of the fold-down of one receiver. |
| `fn fold(&self, planar: &[Vec<f32>]) -> [Vec<f32>; 2]` (`ams81`, `Ams81`) | Folds planar channels to [L, R] with the selected mix. |
| `fn loop_out(&self, planar: &[Vec<f32>]) -> Vec<Vec<f32>>` (`ams81`, `Ams81`) | Gives the loop out (X67-5 / 6), 5.1. |
| `fn select(&mut self, s: Select)` (`ams81`, `Ams81`) | Selects `s`. |
| `fn store(&mut self, name: &str, stream: Option<String>) -> Result<(), String>` (`ams81`, `Ams81`) | Stores what plays now (the live preset or the mix of a pair) into preset `name`, and selects it. |
| `fn select_name(&self) -> String` (`ams81`, `Ams81`) | Gives the name of the selection: "1/2" … "7/8", "A" … "D" or "Lo/Ro". |
| `fn parse_select(s: &str) -> Option<Select>` (`ams81`, `Ams81`) | Reads a selection: "1/2" … "7/8", "A" … "D", "LoRo" (or "Lo/Ro"). |
| `fn to_json(&self) -> Value` (`ams81`, `Ams81`) | Gives the settings as JSON: {select, presets (A–D and the pairs), streams, live}. |
| `fn set_gain(&mut self, preset: &str, side: &str, ch: usize, db: Option<f64>) -> Result<(), String>` (`ams81`, `Ams81`) | Sets one gain: preset A–D or pair 1/2 … 7/8 (its own two channels only), side L / R, channel 0..7, dB (None = off). |
| `fn settings() -> MutexGuard<'static, Vec<Ams81>>` (`ams81`) | Gives the fold-down of each slot. |
| `fn save(all: &[Ams81])` (`ams81`) | Writes the fold-down of each slot to ams81.json: only the slots and the values that differ from a new receiver. |
| `const MXL_STALL: Duration = Duration::from_secs(1)` | The time after which a writer is "stopped" when its head does not move. |
| `fn parse_graph_quantum(out: &str) -> i64` | Gives the PipeWire graph quantum in frames (the PipeWire "packet") from the output of `pw-metadata`. |
| `type PwTarget = (Vec<String>, String, i64)` | The PipeWire node that a point can read: (parec device args, description, channel count). |
| `fn resolve_pipewire_in(kind: &str, reference: &str, objs: Vec<Value>) -> Result<(PwTarget, Vec<Value>), PyErr>` | Finds the node of a hw (ALSA card) or pw (PipeWire node or port id) reference in a pw-dump object list. |
| `fn plug()` (`plugin`) | Registers the plugin, the signal path and the receivers service with the host. |
| `struct TapRing` | A planar Float32 ring for each channel, with waveform bins and meters. |
| `const NUM_BINS: usize = 720` (`TapRing`) | The number of waveform bins. |
| `fn new(channels: usize, packet_frames: usize, sample_rate: u32, seconds: f64) -> Self` (`TapRing`) | Makes an empty ring. |
| `fn write(&mut self, planar: &[Vec<f32>])` (`TapRing`) | Writes one packet (planar) at the write head and updates the meters and the bins. |
| `fn snapshot(&self, bins: usize) -> Vec<Value>` (`TapRing`) | Gives each channel's waveform ({min, max}, `bins` columns) and meters ({peak_db, rms_db}). |
| `fn pcm_since(&self, since: i64, max_frames: usize) -> Option<PcmChunk>` (`TapRing`) | Gives the new ring audio since `since` (planar f32 LE). |
| `fn manual_stream(reference: &str) -> Option<Map<String, Value>>` | Gives the SDP fields of a stream that the user typed: a pasted SDP ("v=0 ..."), or "239.1.2.3:5004" with an optional "/8ch/L24/48000/1.0" (channels, encoding … |
| `fn rtp_payload(pkt: &[u8]) -> Option<(&[u8], u16)>` | Gives the (payload, sequence number) of an RTP packet. |
| `fn decode_pcm(payload: &[u8], bps: usize, channels: usize, scale: f64) -> Vec<Vec<f32>>` | Decodes big-endian interleaved L24 / L16 PCM to planar f32. |
| `fn diagnosis(grp: &str, port: i64, iface: &str, base_rate: f64, rate: f64, ufw: bool) -> (String, Value)` | Gives the (hint, fix) of a silent RTP stream from the multicast rates of the NIC and the state of UFW. |
| `const RING_PACKETS: usize = 10` | The number of packets in a ring when the ring has no fixed time (`seconds` = 0 in `TapRing::new`). |
| `const RING_SECONDS: f64 = 10.0` | The time that each ring holds, in seconds. |
| `const MAX_CHANNELS: usize = 16` | The maximum number of channels of a point. |
| `const FLOW_ID: &str = "wbs-test-point"` | The MXL flow id of the test point. |
| `struct Slot` | One slot: the test point or one receiver. |
| `const SLOTS: [Slot; 19]` | The table of all slots: the test point, NETWORK RX, MOIP RX and RX 1 … 16. |
| `const TEST_POINT: usize = 0` | The index of the test point in `SLOTS`. |
| `fn slot_named(name: &str) -> Option<usize>` | Gives the index of the slot with the name `name` ("testpoint", "network", "rx3" …). |
| `fn slot_of_flow(flow_id: &str) -> Option<usize>` | Gives the index of the slot that writes the MXL flow `flow_id`. |
| `fn slot_of_fold(flow_id: &str) -> Option<usize>` | Gives the index of the receiver whose AMS-81 fold-down has the flow id `flow_id`. |
| `struct PyErr` | An error in the form of a Python exception. |
| `const AROUND_RX: [&str; 1] = ["wbs-cinema-out"]` | The MXL flows that go around the receivers: no receiver line (RX 1 … 16, NETWORK RX, MOIP RX) takes them. |
| `fn around_rx(kind: &str, reference: &str) -> Result<(), String>` | Refuses a source that goes around the receivers (`AROUND_RX`). |
| `fn set_in(slot: usize, kind: &str, reference: &str, label: &str) -> Value` | Stops slot `slot`, then starts it on the source `reference` of the kind `kind`. |
| `fn stop_in(slot: usize) -> bool` | Stops slot `slot`. |
| `fn status_in(slot: usize) -> Value` | Gives the status of slot `slot`: {active, flow_id, fold_flow_id, ams81, point}. |
| `fn ring_snapshot_in(slot: usize, bins: usize) -> Option<Value>` | Gives the ring snapshot (waveform bins and meters) of slot `slot`. |
| `fn pcm_since_in(slot: usize, since: i64, max_frames: usize) -> Option<PcmChunk>` | Gives the new ring audio of slot `slot` since the cursor `since`. |
| `fn source_group_in(slot: usize) -> Option<String>` | Gives the multicast group that slot `slot` receives. |
| `fn fold_snapshot_in(slot: usize, bins: usize) -> Option<Value>` | Gives the snapshot of the AMS-81 fold-down ring of slot `slot`. |
| `fn fold_pcm_since_in(slot: usize, since: i64, max_frames: usize) -> Option<PcmChunk>` | Gives the new audio of the AMS-81 fold-down of a receiver. |
| `fn ams81_status() -> Value` | Gives the fold-down of each receiver: {network: {select, presets, flow_id}, moip: {...}, ...}. |
| `fn receivers_status() -> Value` | Gives the status of each receiver (not the test point): {network: {active, flow_id, point}, moip: {...}, ...}. |
| `fn devices() -> Vec<wbs_plugin::Device>` | Gives each slot (the receivers and the test point) as a device of the plugin. |
| `fn stop_receivers() -> bool` | Stops each receiver (not the test point). |
| `fn set_point(kind: &str, reference: &str, label: &str) -> Value` | Starts the test point on a source. |
| `fn stop_point() -> bool` | Stops the test point. |
| `fn status() -> Value` | Gives the status of the test point, without its flow id. |
| `fn ring_snapshot(bins: usize) -> Option<Value>` | Gives the ring snapshot of the test point. |
| `fn pcm_since(since: i64, max_frames: usize) -> Option<PcmChunk>` | Gives the new ring audio of the test point since the cursor `since`. |

</details>

Crate [`wbs-aes67`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/aes67/src)

<details>
<summary>84 public items</summary>

| Public item | What it does |
|---|---|
| `fn devices() -> Vec<wbs_plugin::Device>` | Gives each transmitter as a device of the plugin: the MXL flow it sends, its group:port and SAP name. |
| `struct Pick` | What a reader asks of the status: only these transmitter keys, only these transmitters. |
| `fn from_query(query: &str) -> Pick` (`Pick`) | Reads `fields` and `flow` from a query. |
| `fn from_body(body: &serde_json::Map<String, Value>) -> Pick` (`Pick`) | Reads `fields` and `flow` from a POST body: a comma list or a list of strings. |
| `fn status() -> Value` | Gives the status of all transmitters, the PTP leader, the announce state and GStreamer. |
| `fn status_pick(pick: &Pick) -> Value` | Gives the status with only the transmitters and keys of `pick`. |
| `fn holds_awake() -> Option<bool>` | Gives true when a running transmitter keeps the Tap awake (wbs_common::demand). |
| `fn any_running() -> bool` | Gives true when a transmitter runs. |
| `fn would_start(body: &serde_json::Map<String, Value>) -> bool` | Gives true when this POST /api/aes67 body starts a transmitter (`all: true`, or a flow switched or toggled on). |
| `fn refuse_start(body: &serde_json::Map<String, Value>) -> Option<String>` | Gives the reason why this POST /api/aes67 body cannot start what it asks for, or None: the transmit gate, and TEST MODE when it starts one test transmitter. |
| `fn batch_would_start(body: &serde_json::Map<String, Value>) -> bool` | Gives true when this POST /api/batch body switches the batch on. |
| `fn control(body: &serde_json::Map<String, Value>) -> Result<Value, String>` | Serves POST /api/aes67: {"flow_id": "...", "enabled": true\|false, "name": "...", "quality": "good\|bad\|ugly"}, or {"all": true\|false}, or {"routed_from": {flow … |
| `fn control_pick(body: &serde_json::Map<String, Value>, pick: &Pick) -> Result<Value, String>` | Does `control` and gives the status with only what `pick` asks for. |
| `fn batch_status() -> Value` | Gives the state of the batch: its synths (mxl) and its transmitters, in table order. |
| `fn batch_control(body: &serde_json::Map<String, Value>) -> Result<Value, String>` | Serves POST /api/batch: {"active": true\|false, "quality": "good\|bad\|ugly"?}. |
| `fn profile_changed(old: &wbs_common::profile::Gates, new: &wbs_common::profile::Gates)` | Applies a live change of the install profile. |
| `fn stop_all() -> Vec<String>` | Stops each transmitter, sends the SAP deletions and withdraws the Bonjour records. |
| `fn flow_path(flow: &str) -> Vec<String>` | Gives the signal path of the flow that a transmitter sends, source first (wbs_plugin::path). |
| `fn current_song() -> String` | Gives the song now: the song of the watcher, asked again when it is more than 3 s old. |
| `fn plug()` (`plugin`) | Registers the plugin and the aes67 service with the host. |
| `enum Quality` | How clean the packets of a transmitter are. |
| `const ALL: [Quality; 3] = [Quality::Good, Quality::Bad, Quality::Ugly]` (`Quality`) | Each quality, in the order of its u8 value. |
| `fn name(self) -> &'static str` (`Quality`) | Gives "good", "bad" or "ugly". |
| `fn parse(s: &str) -> Option<Quality>` (`Quality`) | Reads "good", "bad" or "ugly" (any case). |
| `struct ImpairStats` | The counts of what the impairments did, packet by packet. |
| `struct Impairment` | The network between a transmitter and its receivers. |
| `fn new(seed: u64) -> Self` (`Impairment`) | Makes the network with a random seed, at 48 frames a packet. |
| `fn with_frames(mut self, frames: usize) -> Self` (`Impairment`) | Sets the frames in each packet. |
| `fn step(&mut self, q: Quality, mut pkt: Vec<u8>, stats: &ImpairStats) -> Vec<Vec<u8>>` (`Impairment`) | Takes one packet and gives what to send now. |
| `enum RtspTarget` | What an RTSP URL asks for. |
| `struct RtspRequest` | One RTSP request: its method, URL and CSeq. |
| `fn parse_rtsp_request(text: &str) -> Option<RtspRequest>` | Reads the request line and the CSeq of one RTSP request (the headers up to the blank line). |
| `fn rtsp_target(url: &str) -> Option<RtspTarget>` | Reads the target of rtsp://host:port/by-name/&lt;url-encoded name> or /by-id/&lt;n> (a path alone works too). |
| `fn rtsp_response(code: u16, reason: &str, cseq: Option<&str>, extra: &str, sdp: Option<&str>) -> String` | Makes an RTSP/1.0 response. |
| `fn rtsp_reply(text: &str, lookup: impl Fn(&RtspTarget) -> Option<String>) -> String` | Answers one request: OPTIONS, or DESCRIBE of a transmitter. |
| `fn sdp(tx_id: &str, flow: &str, engine: Engine, name: &str, version: u32, group: Ipv4Addr, channels: usize, sample_rate: u32, frames: usize, refclk: &str, info: &SdpInfo,` | Gives the SDP (RFC 4566 with the AES67 / RFC 7273 clock attributes) of one transmitter. |
| `fn path_lines(path: &[String], last: &str, base: &str) -> String` | Gives the signal path lines of the SDP (wbs_plugin::path), at the session level before m=. |
| `struct SdpInfo` | What the SDP of a transmitter says about its signal (the i= lines and the block of each channel). |
| `fn channel_lines(chans: &[services::ChannelDesc], first: usize, n: usize) -> String` | Gives the block of each channel for channels `first .. first+n` of a described flow, numbered from 01. |
| `fn pick_frames(payload: &[u8], nch: usize, n: usize, first: usize, channels: usize) -> Vec<Vec<f32>>` | Gives interleaved frames of `channels` channels from planar f32 LE (`nch` channels × `n` frames), from channel `first`. |
| `fn dyn_label(l: &str) -> String` | Gives the label of an on-demand flow: "Ward-Beck Master Bus (Float32 5.1).Compressed" -> "Master Bus 5.1.Compressed". |
| `fn sap_packet(flow_id: &str, version: u32, sdp: &str, delete: bool) -> Vec<u8>` | Makes a SAP packet (RFC 2974): v1, IPv4 origin, no auth, application/sdp payload. |
| `fn l24(frames: &[Vec<f32>]) -> Vec<u8>` | Gives interleaved big-endian 24-bit samples. |
| `fn rtp_packet(seq: u16, ts: u32, ssrc: u32, frames: &[Vec<f32>]) -> Vec<u8>` | Makes an RTP packet: the 12-byte header and the L24 payload. |
| `const PAYLOAD_TYPE: u8 = 96` | The RTP payload type of each transmitter. |
| `const PTIME_FRAMES: usize = 48` | The frames in one packet at 48 kHz (1 ms). |
| `const ENGINE_FLOWS: [&str; 4] =` | The engine flows that transmit, in the order of the router (X67-1 … 4 = groups .1 … .4). |
| `const SPITTER_FLOWS: [(usize, &str); 5]` | The Bit Spitter's own transmitters: its 1, 2, 4, 8 and 16-channel flows (mxl spitters), groups .11 … .15 (by-id 11 … 15). |
| `const SPITTER_INDEX: usize = 10` | The group index of the first Bit Spitter transmitter (.11). |
| `const LOOP_OUTS: [(&str, &str); 2] = [("wbs-network-ams81", "Network loop out") …` | The loop outs, X67-5 / 6 (groups .5 / .6): the AMS-81 outputs of the network and MoIP receivers, 48 kHz 5.1. |
| `const RX8_INDEX: usize = 22` | The group index of the first stereo transmitter of the RX-8 (rx1, .23). |
| `const RX8_INDEX_2: usize = 44` | The group index of the transmitter of rx9 (.45). |
| `const RX8_OUTS: usize = 16` | The number of RX-8 stereo transmitters. |
| `fn rx8_index(n: usize) -> usize` | Gives the group index of the fold-down of receiver line `n` (0-15). |
| `fn rx8_fold(n: usize) -> String` | Gives the flow id of the fold-down of receiver line `n` (0-15): "wbs-rx&lt;n+1>-ams81". |
| `struct Extra` | One wide or odd-rate transmitter of the Bit Spitter (groups .16 … .22, by-id 16 … 22). |
| `const SPITTER_EXTRA: [Extra; 7]` | The wide and odd-rate transmitters of the Bit Spitter. |
| `const EXTRA_INDEX: usize = SPITTER_INDEX + SPITTER_FLOWS.len()` | The group index of the first wide or odd-rate transmitter (.16). |
| `const BATCH_INDEX: usize = 30` | The group index (by-id - 1) of the first batch transmitter (by-id 31). |
| `const DYN_INDEX: usize = 60` | The group index of the first transmitter made on demand (.61). |
| `const DYN_MAX: usize = 40` | The number of groups for the transmitters made on demand. |
| `const DYN_INDEX_2: usize = 202` | The group index of the second block of transmitters made on demand (.203). |
| `const DYN_MAX_2: usize = 48` | The number of groups in the second block. |
| `const LTC_INDEX: usize = 160` | The group index of the first LTC transmitter (.161). |
| `const LTC_MAX: usize = 22` | The number of LTC transmitters. |
| `const ROUTER_INDEX: usize = 190` | The group index of the first router output (.191). |
| `const ROUTER_MAX: usize = 12` | The number of router outputs. |
| `fn router_slot(flow_id: &str) -> Option<usize>` | Gives the place of a router output in its block: "wbs-router-out-3" → 2. |
| `fn ltc_slot(flow_id: &str) -> Option<usize>` | Gives the place of an LTC flow in the LTC block: "wbs-ltc-29df-utc" → its place (rate by rate, UTC / COMPUTER / OFFSET). |
| `fn on_demand(flow_id: &str) -> bool` | Gives true when the flow gets a transmitter on demand. |
| `fn frames_for(channels: usize, rate: u32) -> usize` | Gives the frames in each packet for `channels`: 1 ms up to 8 channels, else 125 µs. |
| `const GST_OFFSET: usize = 100` | The group index of a twin is the index of its native transmitter + 100 (.101 …). |
| `const GST_SUFFIX: &str = ".gst"` | The end of the id of a twin. |
| `enum Engine` | What puts the packets of a transmitter on the wire. |
| `fn name(self) -> &'static str` (`Engine`) | Gives "native" or "gst". |
| `fn ptime_text(frames: usize, rate: u32) -> String` | Gives the ptime of the SDP (ms) for `frames` at `rate`: "1", "0.125", "1.08844". |
| `fn port() -> u16` | Gives the RTP port (WBS_AES67_PORT, default 5004). |
| `fn rtsp_port() -> u16` | Gives the RTSP port (WBS_AES67_RTSP_PORT, default 9010). |
| `fn ttl() -> u32` | Gives the multicast TTL (WBS_AES67_TTL, default 16). |
| `fn group_for(index: usize) -> Ipv4Addr` | Gives the multicast group of the transmitter at `index`: 239.69.&lt;host octet 4>.&lt;index + 1>, or the base of WBS_AES67_NET. |
| `fn groups() -> Vec<Ipv4Addr>` | Gives each group that this Tap can transmit on, running or not: the natives and their twins, the batch, the RX-8, the on-demand, LTC and router blocks. |
| `fn is_loop(source: Option<&str>, ours: &[Ipv4Addr]) -> bool` | Gives true when a receiver that takes `source` gives one of our own groups back into a loop out. |
| `fn sanitize_name(raw: &str) -> Option<String>` | Cleans a transmitter name from a request: trimmed, no control characters, at most 64 characters. |
| `fn autostart()` | Starts the transmitters of WBS_AES67 at the start: "all" (or "1"), or a comma list of flow ids. |

</details>

Crate [`wbs-diagnostics`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/diagnostics/src)

| Public item | What it does |
|---|---|
| `fn plug()` (`plugin`) | Plugs diagnostics into the host. |
| `fn sound() -> Value` (`sound`) | Gives GET /api/sound: the check, max. one time each 2 s. |
| `fn mark_start()` | Sets the start time. |
| `fn audio_backend() -> &'static str` | Gives the audio back end that this build uses on this OS. |
| `fn tools() -> Value` | Gives the programs that the Tap calls on this OS, and if each is on PATH. |
| `fn report() -> Value` | Gives GET /api/diagnostics: the Tap, the profile, the tools, the capabilities, the sound server, the clients, PTP, SAP, NTP, the AES67 transmitters and the … |
| `fn bundle() -> String` | Gives one text file for a bug report: the report, then the last 1500 log lines. |
| `fn startup_banner()` | Writes the first lines of each log: what runs where, and what is missing. |

Crate [`wbs-setup`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/setup/src)

| Public item | What it does |
|---|---|
| `fn plug()` (`plugin`) | Plugs /api/settings and /api/profile into the host. |

### Face

<details>
<summary>145 exports</summary>

| Export | File | What it is |
|---|---|---|
| `const amsMix` | [src/ams81.ts](src/ams81.ts) | Gives what the mixer shows for selection `sel`: the live mix of a preset, or the mix of a pair. |
| `const AMS_PAIRS` | [src/ams81.ts](src/ams81.ts) | The pair keys of the AMS-81. |
| `const AMS_PRESETS` | [src/ams81.ts](src/ams81.ts) | The preset keys A–D. |
| `const amsSelection` | [src/ams81.ts](src/ams81.ts) | Gives the API name of a selection ('Lo/Ro' → 'LoRo'). |
| `const AMS_LOWEST` | [src/ams81.ts](src/ams81.ts) | The gains of each side of an AMS-81: −15 … +15 decibels or off (FADER_OFF). |
| `panToLR(level, pan)` | [src/ams81.ts](src/ams81.ts) | Changes a level (decibels, null = off) and a pan (−1 L … +1 R, constant power: the centre is −3 decibels each side) into L / R decibels. |
| `lrToPan(left, right)` | [src/ams81.ts](src/ams81.ts) | Changes L / R decibels into a level and a pan (the inverse of panToLR). |
| `const PG_PLATE` | [src/ams81.ts](src/ams81.ts) | The P&G escutcheon art. |
| `const ELMA_KNOB` | [src/ams81.ts](src/ams81.ts) | The black ribbed Elma knob of the modules, the knob of the EQs (insert-bucket.ts elmaKnobSvg). |
| `const ELMA_GAIN` | [src/ams81.ts](src/ams81.ts) | The same knob with its two wings, for a gain. |
| `const PAN_LAW` | [src/ams81.ts](src/ams81.ts) | The silk screens of PAN (or `BAL`), PUSH and PICK, for the .wr-pan that holds the knob: 0, and from it an arc to each side that grows to its full width. |
| `const PUSH_LAW` | [src/ams81.ts](src/ams81.ts) | – |
| `const PICK_LAW` | [src/ams81.ts](src/ams81.ts) | – |
| `const pushRot` | [src/ams81.ts](src/ams81.ts) | Gives the knob angle of a PUSH (−1 closer … +1 away) or a PICK (−1 up … +1 down): 0 is at 3 o'clock, as on the silk screen. |
| `const programmePosition` | [src/ams81.ts](src/ams81.ts) | Gives where the cap is (0 bottom … 1 top) for a fader value. |
| `const mixStrip` | [src/ams81.ts](src/ams81.ts) | Gives one AMS-81 channel strip, made one time (renderAms81 sets its values): the fader with the meter of the channel beside it (the micro POD-22 of the host … |
| `ams81Modules(slot, name, receiveFlow, meters)` | [src/ams81.ts](src/ams81.ts) | Gives the four AMS-81 pair modules of the receiver on Tap slot `slot` (rx1 … rx16), named `name`; `receiveFlow`: the flow whose channels the meters show (the … |
| `wireAms81(element, host)` | [src/ams81.ts](src/ams81.ts) | Connects the controls of the AMS-81s in the receivers tab `el`: presets (tap, hold), pairs, faders, pans, `CH` ON. |
| `renderAms81(receiveElement, ams81, status, ams81Memory)` | [src/ams81.ts](src/ams81.ts) | Draws the AMS-81 rows: the lit selection, the pairs past the channels of the stream dark, the mix of the preset. |
| `amsApiOf(control, slot, name, unit)` | [src/ams81.ts](src/ams81.ts) | Gives the API card for an AMS-81 key, fader, pan or `CH` ON of the receiver on `slot`, named `name` (`a`: its fold-down). |
| `gridKeys(root)` | [src/grid-keys.ts](src/grid-keys.ts) | Makes each crosspoint grid in `root` one Tab stop with the arrows inside. |
| `keepGridFocus(gone)` | [src/grid-keys.ts](src/grid-keys.ts) | Gives the focus back to the grid when the key in focus goes away (OFF pressed: it greys out and drops the focus). |
| `const HARDWARE_OUTPUT_MODULE` | [src/hw-outputs.ts](src/hw-outputs.ts) | The `HW` OUT module at the end of the routing bay (hidden: each output has its M475A in the Monitoring bucket). |
| `class HardwareOutputs` | [src/hw-outputs.ts](src/hw-outputs.ts) | The `HW` OUT grid: its poll, its meters and its crosspoints. |
| `const INPUTS` | [src/kit.ts](src/kit.ts) | The inputs of the router (the rows), channel 1 … channel 8. |
| `const IN_COLOURS` | [src/kit.ts](src/kit.ts) | The colours of the inputs: the resistor code 1 … 8. |
| `const RECEIVERS` | [src/kit.ts](src/kit.ts) | The receiver rows: the receiver slot in the Tap, the flow that the router plays and meters (the AMS-81 stereo fold-down) and the full multichannel flow that it … |
| `const isReceiverRow` | [src/kit.ts](src/kit.ts) | Tells if `row` is a receiver row. |
| `const OUTPUTS` | [src/kit.ts](src/kit.ts) | The outputs of the router (the columns), by what they are: the four INPUT keys of the meter (`MTR`), the sound card outputs (hardware), the MXL flows in … |
| `const OUT_ROUTER` | [src/kit.ts](src/kit.ts) | The column of the first output of the router in the Tap (`RTR` 1 … `RTR` 12, /api/router; 11 and 12 since 2026-12-08). |
| `const ROUTER_OUTPUTS` | [src/kit.ts](src/kit.ts) | The number of `RTR` outputs. |
| `const isRouterColumn` | [src/kit.ts](src/kit.ts) | Tells if `column` is an `RTR` output. |
| `const TAB_FLOW` | [src/kit.ts](src/kit.ts) | The flow of the shared tab in the Tap. |
| `const ROW_RECEIVER` | [src/kit.ts](src/kit.ts) | The RX-8 line that an input row plays, by row: its AMS-81 fold, `wbs-rx<n>-ams81`, in place of the source of the row. |
| `const saveRowReceiver` | [src/kit.ts](src/kit.ts) | Keeps ROW_RECEIVER in this browser. |
| `const ROW_FLOW` | [src/kit.ts](src/kit.ts) | Gives the MXL flow of an input row in the Tap (what a router output takes), or null (the sound card). |
| `const SHORT_OUT` | [src/kit.ts](src/kit.ts) | The short names of the outputs. |
| `const MXL_FLOW` | [src/kit.ts](src/kit.ts) | The MXL flow of each transmitter column (X67-3 follows its 400 / 100 hertz switch). |
| `const METERS` | [src/kit.ts](src/kit.ts) | The number of meter columns (0 … 3: Meter Input 1 … 4). |
| `const NAME_COLUMNS` | [src/kit.ts](src/kit.ts) | The width of a name screen: 16 characters (a longer name scrolls when its strip is selected). |
| `const FAN_COLUMNS` | [src/kit.ts](src/kit.ts) | The width of the M498 screens: fewer, larger characters; a longer text scrolls. |
| `const CHANNEL_COLUMNS` | [src/kit.ts](src/kit.ts) | The width of a channel label: 8 characters, yellow. |
| `const OUT_SPEAKERS` | [src/kit.ts](src/kit.ts) | The column of hardware output 1 (Speakers). |
| `const OUT_CUE` | [src/kit.ts](src/kit.ts) | The column of hardware output 2 (Cue/HP). |
| `const GRID_COLUMNS` | [src/kit.ts](src/kit.ts) | The columns that the grid shows: sixteen modules, one output each, with its meter on top and one key for each input, one lit. |
| `const RACK_COLS` | [src/kit.ts](src/kit.ts) | The columns of the two buckets, eight each. |
| `const PAIR_SIDE` | [src/kit.ts](src/kit.ts) | Gives the side of an output in its module: always 'a' (each output has its own module, with the meter on top). |
| `const OUT_REPEATER` | [src/kit.ts](src/kit.ts) | The column of X67-1 (Repeater). |
| `const OUT_POD33` | [src/kit.ts](src/kit.ts) | The column of X67-2 (POD-33 1 kilohertz). |
| `const OUT_POD33_LOW` | [src/kit.ts](src/kit.ts) | The column of X67-3 (POD-33 400 / 100 hertz, switchable). |
| `const OUT_BITS` | [src/kit.ts](src/kit.ts) | The column of X67-4 (Bit Spitter). |
| `const OUT_NET_LOOP` | [src/kit.ts](src/kit.ts) | The column of X67-5 (Network loop out). |
| `const OUT_MOIP_LOOP` | [src/kit.ts](src/kit.ts) | The column of X67-6 (MoIP loop out). |
| `const IN_POD33` | [src/kit.ts](src/kit.ts) | The row of POD-33 reference 1; reference 2 … 4 are the next three rows. |
| `const POD33_OUTPUTS` | [src/kit.ts](src/kit.ts) | The number of POD-33 outputs (reference 1 … 4). |
| `const IN_BITBUDDY` | [src/kit.ts](src/kit.ts) | The row of the Bit Buddy (after the POD-33 rows). |
| `const IN_TAB` | [src/kit.ts](src/kit.ts) | The row of the browser tab (channel 2). |
| `const IN_SOUNDCARD` | [src/kit.ts](src/kit.ts) | The row of the sound card input (channel 1). |
| `const SPEAKERS` | [src/kit.ts](src/kit.ts) | The channel names of each layout: 5.1, 7.1, 7.1.4 (Atmos bed); other counts by number. |
| `const isPod33Row` | [src/kit.ts](src/kit.ts) | Tells if `row` is a POD-33 row. |
| `const M498_TOP` | [src/m498.ts](src/m498.ts) | The heads of the two modules: the screens module is an RX-8 (eight inputs, picked and named as the RX-8 of the receivers), the meters module is the MP8. |
| `const M498_FOOT` | [src/m498.ts](src/m498.ts) | The foot of the MP8: INPUTS and the screws. |
| `model498Cells(channel, index, _art, meter)` | [src/m498.ts](src/m498.ts) | Gives the two cells of input `idx`: its screen and its meter (`meter`: the markup of the VU, given what goes on its bezel: the yellow alias, user 2026-12-08 … |
| `setWhat(container, row, text)` | [src/m498.ts](src/m498.ts) | Puts `text` on the second line of input `row` (the picker of a sound card stays above it, invisible, to choose the device). |
| `fanScreens(container, relative, isLive)` | [src/m498.ts](src/m498.ts) | Spreads the screens and the meters of the MP8: the screen and the VU of each input side by side, evenly down the whole module, from below its head to above its foot. |
| `meterFace(container, row, relative)` | [src/m498.ts](src/m498.ts) | Gives the VU face of input `r` (the drawn meter, not the box around it: its SVG (Scalable Vector Graphics) fills the box at the shape of its viewBox). |
| `const outputTop` | [src/output-module.ts](src/output-module.ts) | Gives the head of the module of output `a`: a screw and the model POD02. |
| `const outputFoot` | [src/output-module.ts](src/output-module.ts) | Gives the foot of the module of output `a`: its OFF key, its tag and name, then a screw. |
| `const offKey` | [src/output-module.ts](src/output-module.ts) | Gives the OFF key of an output (product review S10, XTM (Ward-Beck XTM console)#51). |
| `outputTagRow(channel, index, pod33LowHertz)` | [src/output-module.ts](src/output-module.ts) | Gives the tag (`MTR` 1 … / RTR (Right Top Rear) 1 …) and the name of an output, at the foot of the module, between the last key and the screw. |
| `crosspointCells(channel, index, columns)` | [src/output-module.ts](src/output-module.ts) | Gives the crosspoints of input `idx`, one for each column of `cols` (the eight of a bucket), lit in the colour of the input. |
| `outName(index, pod33LowHertz)` | [src/output-module.ts](src/output-module.ts) | Gives the name of an output beside the tag of its meter (the 400 hertz name switches 400 / 100 hertz; an MXL (Media eXchange Layer) name opens its flow). |
| `const outTapes` | [src/output-module.ts](src/output-module.ts) | The tapes on the black of the output meters: a click on the black puts one on. |
| `outputCell(channel, index, cell, _pod33LowHertz, meter)` | [src/output-module.ts](src/output-module.ts) | Gives the meter of a module: the square VU of the output with its tag and name on the black of the case. |
| `const PRESETS` | [src/presets.ts](src/presets.ts) | The presets of the router, expanded to all its rows. |
| `const cloneMatrix` | [src/presets.ts](src/presets.ts) | Gives a copy of a matrix, each row filled out to the number of outputs. |
| `const PROFILES` | [src/profile-face.ts](src/profile-face.ts) | The profiles of the Tap, in the order of their keys (wbs_common::profile). |
| `const PROFILE_LAMPS` | [src/profile-face.ts](src/profile-face.ts) | The lamps of the face, in their order on the panel. |
| `profileView(status, version)` | [src/profile-face.ts](src/profile-face.ts) | Gives what the face shows for an answer of GET /api/profile and the Tap's version (null: no Tap). |
| `profileFace()` | [src/profile-face.ts](src/profile-face.ts) | Gives the HTML (HyperText Markup Language) of the Profile face. |
| `class ProfileFace` | [src/profile-face.ts](src/profile-face.ts) | The Profile face in one element. |
| `const AROUND_RX` | [src/receiver.ts](src/receiver.ts) | The MXL flows that go around the receivers: no receiver line (nor the router's channel 8 / MoIP receiver) lists them. |
| `const shortAge` | [src/receiver.ts](src/receiver.ts) | Gives the age of a writer in short form: 45s · 29m · 12h · 3d. |
| `const mxlListed` | [src/receiver.ts](src/receiver.ts) | Tells if the pickers list the MXL flows. |
| `showMoreStreams(picker, back, redraw)` | [src/receiver.ts](src/receiver.ts) | "More…" picked on `sel`: from now on, each picker lists the MXL flows (`redraw` fills them). |
| `receiverPickerHtml(all, streams, mxl, currentId, marks)` | [src/receiver.ts](src/receiver.ts) | Gives the picker of a receiver: the announced AES67 / SAP streams first, below their heading; the MXL flows by domain behind "More…" (not the flows that go … |
| `class RouterApiCard` | [src/router/api-card.ts](src/router/api-card.ts) | The router up to here: the API (Application Programming Interface) card: the request behind each control of the router. |
| `const RECEIVER_AMS_ROW` | [src/router/constants.ts](src/router/constants.ts) | The receivers tab's one AMS-81: channel 8 (Network) |
| `const UNDO_STEPS` | [src/router/constants.ts](src/router/constants.ts) | The most route changes that undo keeps. |
| `const IN_ALIAS_KEY` | [src/router/constants.ts](src/router/constants.ts) | The localStorage key of the aliases of the M498 inputs (src/app/input-assign.ts reads the same key). |
| `const POD_FREQUENCIES` | [src/router/constants.ts](src/router/constants.ts) | The frequencies that a POD-33 reference can play from its selector, hertz (0 = silence). |
| `const BIT_PATTERNS` | [src/router/constants.ts](src/router/constants.ts) | The patterns of the Bit Spitter on its selector. |
| `const FLOW_MASTER` | [src/router/constants.ts](src/router/constants.ts) | The MXL flow of the master bus of the Tap. |
| `const FLOW_TONE` | [src/router/constants.ts](src/router/constants.ts) | The MXL flow of reference 1 of the POD-33. |
| `const referenceFlow` | [src/router/constants.ts](src/router/constants.ts) | Gives the flow of reference n in the Tap (reference 1 wbs-flow-ref-tone, reference 2 … 4 wbs-flow-ref-tone-2 … -4). |
| `const POD_ON_KEY` | [src/router/constants.ts](src/router/constants.ts) | The localStorage key of the on / off state of the references. |
| `const FLOW_BITS` | [src/router/constants.ts](src/router/constants.ts) | The MXL flow of the Bit Spitter. |
| `class RouterGenerators` | [src/router/generators.ts](src/router/generators.ts) | The router up to here: the generators: the POD-33 references and the Bit Spitter. |
| `class RouterMeters` | [src/router/meters.ts](src/router/meters.ts) | The router up to here: the meters: the level of each source, the sound card and tab probes, and the needles. |
| `class RouterReceivers` | [src/router/receivers.ts](src/router/receivers.ts) | The router up to here: the receivers and the input pickers: received streams, sound cards, input names and the AMS-81 fold-downs. |
| `class RouterRendering` | [src/router/rendering.ts](src/router/rendering.ts) | The router up to here: the rendering: the markup of the grid and the display of each change of state. |
| `class RouterRouting` | [src/router/routing.ts](src/router/routing.ts) | The router up to here: the routing: crosspoints, input selection, back-up sources, undo and presets. |
| `class RouterState` | [src/router/state.ts](src/router/state.ts) | The router up to here: what the router knows: its state, which routes are possible and what each input and output is called. |
| `class RouterTapClient` | [src/router/tap-client.ts](src/router/tap-client.ts) | The router up to here: the Audio Tap client: the watch on the Tap, what the router sends it and what it reads back. |
| `class RouterWires` | [src/router/wires.ts](src/router/wires.ts) | The router up to here: the wires drawn from each input to the outputs that it feeds. |
| `const RX8` | [src/rx8.ts](src/rx8.ts) | The lines of the RX-8 module. |
| `const RECEIVE_LINES` | [src/rx8.ts](src/rx8.ts) | The lines of the two receiver buckets. |
| `const receive8Slot` | [src/rx8.ts](src/rx8.ts) | Gives the slot of line `n` (0 …) in the Tap: receive&lt;n+1>. |
| `const receive8Fold` | [src/rx8.ts](src/rx8.ts) | Gives the AMS-81 fold-down flow of line `n`: wbs-rx&lt;n+1>-ams81. |
| `const ALIAS_COLUMNS` | [src/rx8.ts](src/rx8.ts) | The width of an alias: 8 characters of yellow dot matrix (the same as the inputs of the M498). |
| `aliasHtml(attribute, line, who)` | [src/rx8.ts](src/rx8.ts) | Gives a yellow alias screen (`attr`: its data attribute, line `n`, `who`: for its labels). |
| `renderAlias(element, alias, error?)` | [src/rx8.ts](src/rx8.ts) | Draws an alias screen: the name in yellow, or a fault as the yellow dot alarm (its message is the tooltip). |
| `askAlias(title, value, others, done)` | [src/rx8.ts](src/rx8.ts) | Opens the dot keyboard for a new alias (`others`: the names already given, offered as words). |
| `receive8Module()` | [src/rx8.ts](src/rx8.ts) | Gives the RX-8 module: a red picker and a yellow alias on each line. |
| `receiveModules()` | [src/rx8.ts](src/rx8.ts) | Gives the receivers `RX` 1 … `RX` 16, each one 5-wide unit (`data-rack-units` 5: two to a bucket of ten, kept together): the `RX` module (the red picker, its … |
| `class Receive8` | [src/rx8.ts](src/rx8.ts) | The state of the RX-8: the stream and the alias of each line, and what the Tap tells. |
| `placeReelTapeSwitcher(container, daemonUrl)` | [src/sa141.ts](src/sa141.ts) | Puts the M488 in a new module after the router's hardware outputs (once) and starts it. |
| `const SOUND_LAMPS` | [src/sound-face.ts](src/sound-face.ts) | The lamps of the face, in their order on the panel. |
| `soundView(status)` | [src/sound-face.ts](src/sound-face.ts) | Gives what the face shows for a state of GET /api/sound (null: no Tap, or a Tap without /api/sound). |
| `soundFace()` | [src/sound-face.ts](src/sound-face.ts) | Gives the HTML (HyperText Markup Language) of the sound-server face. |
| `class SoundFace` | [src/sound-face.ts](src/sound-face.ts) | The sound-server face in one element. |
| `const TAB_PATH` | [src/tab-uplink.ts](src/tab-uplink.ts) | The ingest path of the shared tab. |
| `class TabUplink` | [src/tab-uplink.ts](src/tab-uplink.ts) | Sends the audio of one stream to a named ingest of the Tap. |
| `sharedTabUplink(daemonUrl)` | [src/tab-uplink.ts](src/tab-uplink.ts) | Gives the one tab uplink of the page. |
| `const TX8` | [src/tx8.ts](src/tx8.ts) | The lines of one TX-8 module. |
| `const transmit8Name` | [src/tx8.ts](src/tx8.ts) | Gives the name of a transmitter: its name, else its label, else its flow id. |
| `transmit8Screen(name)` | [src/tx8.ts](src/tx8.ts) | Gives a name as the 16 characters of a two-row screen: whole words on each row where they fit, each row shortened (fitDots) and not scrolled. |
| `transmit8ErrorAlarm(flow)` | [src/tx8.ts](src/tx8.ts) | Gives the alarm of a transmitter from its error in the status, or null. |
| `transmit8Order(reply)` | [src/tx8.ts](src/tx8.ts) | Gives the transmitters of a GET /api/aes67 answer in their Tap order (by_id). |
| `transmit8Module(bank)` | [src/tx8.ts](src/tx8.ts) | Gives the HTML (HyperText Markup Language) of TX-8 module `bank` (0 = transmitters 1 … 8). |
| `class Transmit8` | [src/tx8.ts](src/tx8.ts) | The TX-8 modules of one element: the transmitters of the Tap, their lamps and keys. |
| `const DEFAULT_POD33_CONFIG` | [src/types.ts](src/types.ts) | The POD-33 defaults: 1 kilohertz at −18 decibels full scale (Ward-Beck EBU (European Broadcasting Union) 0 VU (Volume Unit) calibration), internal 48 kilohertz, stereo. |
| `const DEFAULT_BITBUDDY_CONFIG` | [src/types.ts](src/types.ts) | The Bit Buddy defaults: a sweep at 48 kilohertz, professional, −20 decibels full scale, clean. |
| `const PIVOT_LEFT` | [src/vu-meter.ts](src/vu-meter.ts) | The pivot x of the L and R needles (they share one face). |
| `const PIVOT_RIGHT` | [src/vu-meter.ts](src/vu-meter.ts) | The pivot x of the R needle (the same face as L). |
| `const PIVOT_VERTICAL` | [src/vu-meter.ts](src/vu-meter.ts) | The pivot y of the needles. |
| `vuDecibelsToAngle(decibels)` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the needle angle for `db` (−42° at rest … +42° full scale), with the VU law referenced to +3. |
| `const clampDecibels` | [src/vu-meter.ts](src/vu-meter.ts) | Clamps `db` to −60 … +3 (a value that is not finite gives −60). |
| `renderMeterPair(prefix, index)` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the strip VU (SVG) of input or output `idx`. |
| `renderArtMeterPair(prefix, index, art, overlay)` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the meter of the host, small, with the two needles of this strip (L black, R red). |
| `artTemplate(art)` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the meter of the host as a template for the strips: a deep copy without its needle and without ids (clip paths and gradients then use the host's own … |
| `renderSquareMeterPair(prefix, index, overlay, short)` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the meter of the router strips: the small square VU (square-vu.ts) with three needles on its pivot: L black, R red, PHASE green and shorter. |
| `const SQUARE_PIVOT` | [src/vu-meter.ts](src/vu-meter.ts) | The pivot of the needles of the square VU (200, 252). |
| `const squareAngle` | [src/vu-meter.ts](src/vu-meter.ts) | Gives the needle angle of the square VU for `db` (VU, 0 = 0 VU). |
| `class WebRouter` | [src/web-router.ts](src/web-router.ts) | The router: 8 inputs × 16 outputs, its generators (POD-33, Bit Spitter), its receivers, its meters and its wires. |

</details>

`data-*` handles (the code looks for them): `data-ams`, `data-ams-grid`, `data-ams-sel`, `data-card`, `data-chbars`, `data-col`, `data-fb-col`, `data-fb-row`, `data-filled`, `data-h`, `data-hw-bar`, `data-hw-sink`, `data-hw-src`, `data-in-alias`, `data-in-idx`, `data-in-pick`, `data-key`, `data-low-hz`, `data-mc-card`, `data-mc-jack`, `data-mc-key`, `data-mc-line`, `data-mc-output`, `data-mc-pick`, `data-mc-power`, `data-mix`, `data-mix-ch`, `data-mix-on`, `data-mtape`, `data-off-col`, `data-on`, `data-open-flow`, `data-out-col`, `data-out-dim`, `data-outch`, `data-profile-key`, `data-profile-lamp`, `data-profile-screen`, `data-rack-units`, `data-reel`, `data-row`, `data-rx-addr`, `data-rx-eye`, `data-rx-info`, `data-rx-meters`, `data-rx-open`, `data-rx-pick`, `data-rx8-alias`, `data-rx8-ams`, `data-rx8-ch`, `data-rx8-pick`, `data-sc-pick`, `data-sound-lamp`, `data-sound-screen`, `data-tx8-bank`, `data-tx8-line`, `data-tx8-name`.

`data-*` marks (the face writes them; the XTM's shell or CSS reads them): `data-btn`, `data-dark`, `data-dm-cols`, `data-dm-rows`, `data-homage`, `data-ink`, `data-meter-ch`, `data-rack-break`, `data-rack-group`, `data-rack-group-name`.
<!-- /made:hooks -->

## Build with it

<!-- made:build -->
The example [docs/example.ts](docs/example.ts):

```ts
/**
 * Puts the first eight AES67 transmitters of the Audio Tap (a TX-8) on a page. Its keys switch them on and off.
 * Why: the shortest use of a face of this repository outside the XTM (Ward-Beck XTM console)'s views.
 */
import { Tx8 } from '../src';

/** Shows one TX-8 in `el`. It reads the Tap only while `el` shows. Gives the function that removes it. */
export function showTransmitters(element: HTMLElement): () => void {
  const transmit8 = new Tx8(element, { banks: 1 });
  return () => { transmit8.dispose(); element.replaceChildren(); };
}
```

Build and test:

```sh
# the face, in the XTM
git clone --recurse-submodules https://github.com/WardBeckSystems/XTM.WBSps.ca && cd XTM.WBSps.ca
npm install && npx vite
```
<!-- /made:build -->

## Reuse it

<!-- made:reuse -->
- **As a crate**: the DSP is [`wbs-router`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/router/src), [`wbs-receivers`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/receivers/src), [`wbs-aes67`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/aes67/src), [`wbs-diagnostics`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/diagnostics/src) and [`wbs-setup`](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap/tree/main/apps/setup/src), in repos of their own.
- **Its engine** is the plugin `router` of the [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap): use it through the routes above.
- **Its engine** is the plugin `receivers` of the [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap): use it through the routes above.
- **Its engine** is the plugin `aes67` of the [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap): use it through the routes above.
- **As a face**: the XTM mounts this repo as `WebRouter/`. The face imports the parts that it shares (the module shell, the dot screens) from the `src/` of the XTM, so it runs inside the XTM or a page with that folder. The XTM uses it so (`src/app.ts`):

  ```ts
  mountLazy(document.getElementById('snapshotsStage'), () => Promise.all([import('./views/snapshots-view'), import('../WebRouter/src/kit')]), ([snapshotModule, kit], stage) => new snapshotModule.SnapshotsView(stage, {
  ```
- **Licence**: Apache 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). Keep the notices. Ward-Beck Systems is a trademark; the licence does not cover the name.
<!-- /made:reuse -->

## Test

<!-- made:test -->
The tests and the procedure by hand: [TEST.md](TEST.md). From the XTM's folder:

```sh
node tools/module-test.mjs WebRouter
```
<!-- /made:test -->

## Files

| File | Job |
|---|---|
| `src/web-router.ts` | The `WebRouter` class: it makes the router, mounts it and wires its events. The class is made of the parts in `src/router/`, each extending the one before |
| `src/router/state.ts` | The state, the possible routes and the names of the inputs and outputs |
| `src/router/generators.ts` | The POD-33 references and the Bit Spitter |
| `src/router/tap-client.ts` | The Audio Tap client: the poll of the Tap, what the router sends and reads |
| `src/router/routing.ts` | The crosspoints, the input selection, back-up sources, undo and presets |
| `src/router/receivers.ts` | The receivers, the input pickers, the sound cards and the AMS-81 fold-downs |
| `src/router/api-card.ts` | The API (Application Programming Interface) card of each control |
| `src/router/wires.ts` | The wires from the inputs to the outputs |
| `src/router/rendering.ts` | The markup of the grid and the display of each change |
| `src/router/meters.ts` | The levels, the probes and the needles |
| `src/router/constants.ts` | Storage keys, flow names and limits |
| `src/presets.ts` | The routing presets (`broadcast`, `pod33`, `bitbuddy`, `all`) and `cloneMatrix` |
| `src/m498.ts` | **RX-8 + MP8** INPUTS (two modules): the screen and meter of each input, line 2 of its screen, the screens spread to their VUs |
| `src/output-module.ts` | An **output module**: its meter, tag and name, head and foot, OFF, the crosspoints |
| `src/receiver.ts` | The module of a **receiver** (presets, stream picker, stream entered by hand, eye, pair keys) and the list of its picker |
| `src/rx8.ts` | The **RX-8** and the S482 audio monitors RX 1 … RX 16: the stream and the yellow alias of each line, its fold-down and transmitter in the Tap |
| `src/tx8.ts` | The **TX-8**: eight AES67 transmitters to a module, their lamps (`/api/aes67`), their on / off keys and their alarms |
| `src/sound-face.ts` | The **sound-server face**: the clients of the sound server, its lamps and the NO SOUND alarm (`/api/sound`) |
| `src/profile-face.ts` | The **Profile face**: the install profile, its gate lamps, the version and the profile keys (`/api/profile`) |
| `src/ams81.ts` | The **AMS-81** pair modules: P&G fader, Elma pan knob, CH ON; their keys and mix, their API card |
| `src/sa141.ts`, `src/sa141.css` | **M488**: the SA141 reel tape switcher |
| `src/grid-keys.ts` | The keyboard of the crosspoint grid: one Tab stop, the arrow keys move inside it |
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

## Audio Tap endpoints

The [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) (Rust) does the audio. Without it
the router is the tab and the sound card only.

| Endpoint | |
|---|---|
| `GET` / `POST /api/bitbuddy`, `POST /api/bitbuddy/file` | the one shared Bit Buddy (polled every 1.5 s) and its looped file |
| `POST /api/test_tone` | the POD-33 output being played |
| `POST /api/mxl/low_tone` | X67-3 at 400 or 100 Hz |
| `GET` / `POST /api/aes67` | the transmitters; their names and `routed_from` (SDP `i=`) follow what is routed into them |
| `GET /api/aoip/multicast`, `GET /api/status` | the streams a receiver can pick: SAP sessions, every MXL audio flow |
| `GET` / `POST /api/receiver`, `GET` / `POST /api/ams81` | the receivers (`network`, `moip`, `rx1` …) and their AMS-81s |
| `GET` / `POST /api/router` | the router outputs: `{"out": 1, "inputs": ["<flow id>"]}` |
| `GET /api/sound` | the sound server (Sound server face) |
| `GET` / `POST /api/profile`, `GET /api/version` | the install profile: `{"profile": "listen"}`; the Tap version |
| `/api/ingest/browser` | the audio of the shared browser tab (`tab-uplink.ts`) |
| `GET /api/testpoint` | what is on the meters |
| `GET /api/mxl/rings?bins=60` | each input's and output's own level, every channel |
| `POST /api/force_speakers` | `routeToSpeakers()` |
| `GET` / `POST /api/hw` | the HW OUT grid |

## Used by

- [XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca): the `WebRouter/` submodule, the **routing** and
  **receivers** views in the footer's INPUTS drop-up, and the TX-8 in OUTPUTS ▸ TRANSMITTERS.

## MIDI 2.0

The files [midi/README.md](midi/README.md) and [midi/profile.json](midi/profile.json) give the MIDI (Musical Instrument Digital Interface) 2.0 profile. The status is draft. The manufacturer identifier 7D is for development only. A tool writes these files. Do not edit them.

The Tap plugins `router`, `receivers` and `aes67` publish no parameters. Thus this module has no MIDI 2.0 device. To
control it, use the API.

## Install and deploy

The module is part of the XTM. The audio work is done by the Audio Tap.

1. [Install the Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap#-quick-start).
2. Open the XTM on INPUTS ▸ ROUTING.

To build the XTM with a change of this repository, put the commit in the `WebRouter` submodule. Then:

```sh
git clone --recurse-submodules https://github.com/WardBeckSystems/XTM.WBSps.ca && cd XTM.WBSps.ca
npm ci
npm run dev      # a development page on this computer
npm run build    # the site, in dist/
```

To publish the site, the maintainer runs `./deploy.sh` in the XTM. It needs the server credentials.

`npm run dev` in this repository starts the demo page (`demo/main.ts`). The demo imports files of the XTM, so it
operates only when this repository is in the XTM folder. This is not tested.

## Licence

© 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the [Apache License 2.0](LICENSE). Ward-Beck Systems is a trademark ([Ward-Beck.ca](https://ward-beck.ca)).
