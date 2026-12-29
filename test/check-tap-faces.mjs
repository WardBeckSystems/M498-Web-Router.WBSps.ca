/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Checks the sound-server face and the Profile face (XTM.WBSps.ca#50) in jsdom, with a stub Tap in the page.
 *
 *   sound    /api/sound ok:false shows the yellow alarm NO SOUND (CONNECTED out); ok:true clears it within 5 s and
 *            shows CLIENTS 23/64 with CONNECTED lit; no Tap shows NO TAP
 *   profile  profile listen: RECEIVE lit, TRANSMIT and ANNOUNCE out, the LISTEN key lit, the version on row 2; the
 *            profile full (a restart of the Tap): the lamps change within 5 s
 *   keys     a push that the Tap refuses (403) shows REFUSED; a push with no answer shows NOT SENT; neither moves the
 *            lit key; an accepted push with restart_needed shows RESTART TAP
 *   confirm  a push that the Tap holds (428) shows a notice with the link to the Tap's confirm page; after the
 *            confirmation the route's answer lights the key
 *   version  a Tap whose site is a different XTM (Ward-Beck XTM console) build shows the yellow alarm VERSION on the Profile screen, both
 *            versions in its tooltip (Ward-Beck-Audio-Tap#4); the same build shows no alarm
 *
 * Why: the issue's test ("killing pipewire-pulse shows the fault", "switching profile ... changes the lamps") must run
 * with no live Tap: killing the sound server drops every audio program on the machine. Nothing here goes to :8467.
 * Run: node SUB MODULE - WebRouter/test/check-tap-faces.mjs (from the XTM; module-test.mjs runs it). Exit 1 on any fault.
 */
import { build } from 'rolldown';
import { JSDOM } from 'jsdom';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = join(dirname(fileURLToPath(import.meta.url)), '..');
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true, url: 'http://xtm.test/' });
for (const name of ['window', 'document', 'Node', 'HTMLElement', 'Element', 'MutationObserver', 'getComputedStyle', 'localStorage', 'sessionStorage', 'location', 'requestAnimationFrame', 'cancelAnimationFrame', 'CustomEvent', 'Event']) globalThis[name] = dom.window[name];
// The build version that vite defines (src/core/tap-version.ts compares it with the Tap's site).
globalThis.__APP_VERSION__ = '26.12.12-32';
// Every element is on screen at once (jsdom has no layout).
globalThis.IntersectionObserver = dom.window.IntersectionObserver = class {
  constructor(callback) { this.fn = callback; }
  observe(element) { queueMicrotask(() => this.fn([{ target: element, isIntersecting: true }])); }
  unobserve() {}
  disconnect() {}
};

// The stub Tap: each path answers from `tap`; a POST is logged and answered from `tap.post`.
const tap = {
  sound: { ok: false, connected: false, clients: null, max_clients: 64, near_limit: false, other_taps: [], fix: { title: 'No sound', why: 'the sound server refuses the Tap' } },
  profile: { profile: 'listen', source: 'tap.json', gates: { receive: true, transmit: false, announce: false, loopback_only: false }, test_mode: false },
  version: { tap_version: '26.12.22' },
  post: null,
  down: false,
};
const posts = [];
const reply = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
globalThis.fetch = dom.window.fetch = (url, options = {}) => {
  if (!/^http:\/\/localhost:8467\//.test(url)) return Promise.reject(new Error(`not the stub Tap: ${url}`));
  if (tap.down) return Promise.reject(new TypeError('Failed to fetch'));
  const path = new URL(url).pathname;
  if ((options.method ?? 'GET') !== 'GET') { posts.push([path, options.body]); return tap.post ? tap.post() : Promise.reject(new TypeError('Failed to fetch')); }
  if (path === '/api/sound') return reply(200, tap.sound);
  if (path === '/api/profile') return reply(200, tap.profile);
  if (path === '/api/version') return reply(200, tap.version);
  if (path.startsWith('/api/confirm/')) return reply(200, tap.outcome);
  return reply(404, {});
};

/** Builds one `TS` file of the repository into a module. `copy` makes a new module (with its own state) of the same file. */
const load = async (file, copy = '') => {
  const out = await build({ input: join(repository, 'src', file), write: false, output: { format: 'esm' }, logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(out.output[0].code + (copy ? `\n// copy ${copy}\n` : '')).toString('base64')}`);
};
const soundModule = await load('sound-face.ts');
const profileModule = await load('profile-face.ts');

let bad = 0;
/** Prints a fault and counts it. */
const check = (ok, what) => { if (!ok) { console.log(`FAIL ${what}`); bad++; } };
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const query = (selector) => document.querySelector(selector);
const lit = (selector) => query(selector)?.classList.contains('on');

// sound: the pure rules first
check(soundModule.soundView(null).screen === 'NO TAP', 'sound: no Tap gives NO TAP');
check(soundModule.soundView({ ok: true, connected: true, clients: 23, max_clients: 64, near_limit: false, other_taps: [{}, {}] }).tips.others.startsWith('2 other'), 'sound: OTHER TAPS tooltip counts 2');
check(soundModule.soundView({ ok: true, connected: true, clients: 60, max_clients: 64, near_limit: true, other_taps: [] }).lamps.near, 'sound: near_limit lights NEAR LIMIT');

// sound: the face, fault then clear
const holder = document.createElement('div');
document.body.appendChild(holder);
new soundModule.SoundFace(holder);
await sleep(200);
const ss = query('[data-sound-screen]');
check(ss.classList.contains('dm-alarm') && /^NO SOUND: the sound server refuses the Tap/.test(ss.title), `sound: ok:false shows NO SOUND (title "${ss.title}")`);
check(!lit('[data-sound-lamp="connected"]'), 'sound: CONNECTED out with ok:false');
tap.sound = { ok: true, connected: true, clients: 23, max_clients: 64, near_limit: false, other_taps: [], fix: null };
await sleep(5200);
check(!ss.classList.contains('dm-alarm') && ss.dataset.dm === 'CLIENTS 23/64', `sound: ok:true clears the alarm within 5 s and shows CLIENTS 23/64 (is "${ss.dataset.dm}")`);
check(lit('[data-sound-lamp="connected"]'), 'sound: CONNECTED lit');
check(!lit('[data-sound-lamp="near"]') && !lit('[data-sound-lamp="others"]'), 'sound: NEAR LIMIT and OTHER TAPS out');

// profile: listen, then full after a "restart" (the stub changes); 5 s poll
new profileModule.ProfileFace(holder);
await sleep(200);
const ps = query('[data-profile-screen]');
check(ps.dataset.dm === 'LISTEN 26.12.22', `profile: screen LISTEN 26.12.22 (is "${ps.dataset.dm}")`);
check(lit('[data-profile-lamp="receive"]') && !lit('[data-profile-lamp="transmit"]') && !lit('[data-profile-lamp="announce"]'), 'profile listen: RECEIVE lit, TRANSMIT and ANNOUNCE out');
check(query('[data-profile-key="listen"]').getAttribute('aria-pressed') === 'true', 'profile listen: the LISTEN key lit');
tap.profile = { profile: 'full', source: 'tap.json', gates: { receive: true, transmit: true, announce: true, loopback_only: false }, test_mode: true };
await sleep(5200);
check(ps.dataset.dm === 'FULL 26.12.22', `profile full: screen FULL (is "${ps.dataset.dm}")`);
check(lit('[data-profile-lamp="transmit"]') && lit('[data-profile-lamp="announce"]') && lit('[data-profile-lamp="test"]'), 'profile full: TRANSMIT, ANNOUNCE and TEST MODE lit');
check(query('[data-profile-key="full"]').getAttribute('aria-pressed') === 'true' && query('[data-profile-key="listen"]').getAttribute('aria-pressed') === 'false', 'profile full: the FULL key lit, LISTEN out');

// keys: refused, no answer, restart needed
const push = async (profile) => { query(`[data-profile-key="${profile}"]`).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); await sleep(100); };
tap.post = () => reply(403, { error: 'the profile is set only from this machine' });
await push('lab');
check(ps.classList.contains('dm-alarm') && ps.title.startsWith('REFUSED: the profile is set only from this machine'), `keys: 403 shows REFUSED (title "${ps.title}")`);
check(query('[data-profile-key="lab"]').getAttribute('aria-pressed') === 'false', 'keys: a refused push does not light LAB');
check(posts.at(-1)?.[0] === '/api/profile' && JSON.parse(posts.at(-1)[1]).profile === 'lab', 'keys: the push is POST /api/profile {profile: "lab"}');
tap.post = null;
await push('local');
check(ps.title.startsWith('NOT SENT'), `keys: no answer shows NOT SENT (title "${ps.title}")`);
tap.post = () => reply(200, { ...tap.profile, profile: 'local', restart_needed: true });
await push('local');
check(ps.title.startsWith('RESTART TAP'), `keys: restart_needed shows RESTART TAP (title "${ps.title}")`);
check(query('[data-profile-key="local"]').getAttribute('aria-pressed') === 'true', 'keys: an accepted push lights LOCAL');

// confirm: a held push gives the link, and the confirmed answer lights the key
const confirmPage = 'http://127.0.0.1:8467/tap/confirm';
tap.outcome = { state: 'waiting' };
tap.post = () => reply(428, { error: 'confirm on the Audio Tap', confirm: { identifier: '0123456789abcdef0123456789abcdef', page: confirmPage, expires_seconds: 30 } });
await push('lab');
check(query('.pg-fix a')?.href === confirmPage, 'confirm: a held push shows the link to the confirm page of the Tap');
check(query('[data-profile-key="lab"]').getAttribute('aria-busy') === 'true', 'confirm: LAB waits');
tap.outcome = { state: 'done', status: 200, body: { ...tap.profile, profile: 'lab' } };
await sleep(1500);
check(!query('.pg-fix'), 'confirm: the notice goes away after the confirmation');
check(query('[data-profile-key="lab"]').getAttribute('aria-pressed') === 'true', 'confirm: the confirmed push lights LAB');

// no Tap: NO TAP on both
tap.down = true;
await sleep(5200);
check(ps.dataset.dm === 'NO TAP' && !ps.classList.contains('dm-alarm'), `no Tap: the Profile screen shows NO TAP, RESTART TAP cleared (is "${ps.dataset.dm}")`);
check(query('[data-profile-key="full"]').disabled, 'no Tap: the profile keys are disabled');
check(ss.dataset.dm === 'NO TAP', `no Tap: the sound screen shows NO TAP (is "${ss.dataset.dm}")`);

// version: a new copy of the face (a new read of /api/version); a hosted page, so a different build is the alarm
tap.down = false;
for (const [site, alarm] of [['26.12.11-27', true], ['26.12.12-32', false]]) {
  tap.version = { tap_version: '26.12.22', site: { dir: '/site', source: 'env', xtm_version: site, xtm_commit: 'cfbfcb5', built: '2026-12-11T00:00:00Z' } };
  const versionModule = await load('profile-face.ts', site);
  const host = document.createElement('div');
  document.body.appendChild(host);
  new versionModule.ProfileFace(host);
  await sleep(300);
  const vs = host.querySelector('[data-profile-screen]');
  if (alarm) check(vs.classList.contains('dm-alarm') && vs.title === 'VERSION: this XTM is 26.12.12-32; the Tap serves XTM 26.12.11-27 (Tap 26.12.22)', `version: a stale site shows VERSION (title "${vs.title}")`);
  else check(!vs.classList.contains('dm-alarm') && vs.dataset.dm === 'FULL 26.12.22', `version: the same build shows no alarm (is "${vs.dataset.dm}")`);
}

console.log(bad ? `${bad} fault(s)` : 'check-tap-faces: all pass');
process.exit(bad ? 1 : 0);
