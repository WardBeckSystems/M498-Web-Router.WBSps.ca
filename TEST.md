# Test: Web Router

The routing bucket (inputs × outputs) and the two receivers with their AMS-81 fold-downs.

## Automated test

Run this command in the XTM ([XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca), where this repository is a submodule):

```sh
node tools/module-test.mjs WebRouter
```

The command uses [test/module-test.json](test/module-test.json). It checks these items:

| Check | What it checks |
|---|---|
| Links | Each link in the Markdown and HTML of this repository resolves to a file that git tracks; each `#anchor` is a heading |
| The XTM, headless, on INPUTS → ROUTING | `.wr-td-crosspoint` and `.wr-matrix-btn` show. No part out of a module, no script error |
| The XTM, headless, on the second bucket of INPUTS → ROUTING | M488 shows, with four knobs and its tape |
| The XTM, headless, on INPUTS → RECEIVERS | Min. 4 modules; S482 and AMS-81 show. No part out of a module, no script error |
| The XTM, headless, on OUTPUTS → TRANSMITTERS | TX-8 shows, with its 8 keys. With the Tap shut out in the page, a push on a TX-8 key leaves it unlit and shows the yellow alarm NOT SENT (not with `--golden`: no Tap, so no key is enabled) |
| `node WebRouter/test/check-tap-faces.mjs` (jsdom, a stub Tap in the page) | Sound server: `ok:false` shows the yellow alarm NO SOUND; `ok:true` clears it within 5 s and shows CLIENTS 23/64 with CONNECTED lit. Profile: `listen` lights RECEIVE only and the LISTEN key; `full` (a restart) changes the lamps within 5 s; a push refused (403) shows REFUSED, no answer NOT SENT, `restart_needed` RESTART TAP. No Tap: NO TAP on both |
| `GET /api/status`, `/api/receiver`, `/api/ams81`, `/api/hw`, `/api/testpoint`, `/api/aes67`, `/api/sound`, `/api/profile`, `/api/version` (only when the Tap answers on :8467, GET only) | 200 JSON with the listed keys |

Exit 0: each part passed or was skipped. A failure gives the reason below the summary table. The screenshot is in the
scratch folder.

## Test by hand

Start the Audio Tap (`http://localhost:8467`) and open the XTM.

1. Open INPUTS → ROUTING. Make sure that each input has its RX-8 screen (name, then what feeds it) and its MP8 VU.
2. Click the crosspoint CH 1 × MTR 1. Make sure that it comes on and that INPUT 1 of the meter now reads the sound
   card. Push OFF below the output: the output is empty. Push Ctrl+Z: the route comes back. A line at the
   foot of the window says so, with an UNDO key. Make three changes and push UNDO three times: each comes back in turn.
3. Click a crosspoint on an output that already has a source. Make sure that the old one goes dark (one input on each
   output).
4. Make sure that a crosspoint that cannot be made is a ghost and does nothing (for example a row that is not a
   POD-33 row on X67-2).
5. Stop the Tap: only CH 1 / CH 2 to the meters and speakers stay. Start it again: the other rows and columns come
   back.
6. Open INPUTS → RECEIVERS. Pick a stream on the screen of a receiver: its eye and the AMS-81 bars move. A bad stream
   shows the yellow blinking alarm.
7. On an AMS-81 pair: move a fader, turn the pan, push CH ON. Tap a preset A–D to recall it; hold it 0.7 s to store.
8. Open OUTPUTS → TRANSMITTERS. The first modules are TX-8s, eight transmitters each. Switch one transmitter on or
   off by curl (`curl -X POST localhost:8467/api/aes67 -d '{"flow_id":"wbs-flow-bit-spitter-2","enabled":true}'`):
   its line goes green (or red) within 1 s. Push its key: it switches, and the key waits until the Tap answers.
9. Set `"profile": "listen"` in the Tap's `tap.json` on a test Tap (never the live one), restart it, push a TX-8 key:
   the line shows the yellow alarm REFUSED, its tooltip the profile's reason. Restore the profile after.
10. Open SETTINGS. The sound-server face shows CLIENTS n/64 and CONNECTED lit. On a test machine (not during a show:
    this stops the sound of every program), stop the sound server
    (`systemctl --user stop pipewire-pulse pipewire-pulse.socket`): within 5 s the face shows the yellow alarm
    NO SOUND. Start it again (`systemctl --user start pipewire-pulse.socket pipewire-pulse`): the alarm goes.
11. On a test Tap (never the live one), set `"profile": "listen"` in `tap.json` and restart the Tap. The Profile face
    shows LISTEN, RECEIVE lit, TRANSMIT and ANNOUNCE out, the LISTEN key lit. Set `"full"`, restart: the lamps change.
    Restore the profile after.

12. On the M488, pick a flow at INPUT SEL. and a router output at the foot. Set SOURCE SEL. to INPUT SEL. and
    OUTPUT SEL. to 1. Make sure that the router output gets the flow. Turn MON. GAIN up and make sure that you hear it.

Last test by hand: none recorded in the git log.

## Links

[.github/workflows/links.yml](.github/workflows/links.yml) checks each Markdown link on each push, each pull request
and each week (two at a time; a 429 counts as a pass). To check the outside links too, add `--external` to the
command above.
