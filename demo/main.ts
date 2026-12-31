/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Standalone demo of the Web Router: a logging stub engine and a sine-wobble level source.
 *
 * Why a separate file: the router can be tried without the XTM (Ward-Beck XTM console) audio engine. Used by: index.html (npm run development).
 */
import { WebRouter, type WebRouterAudio } from '../src';
import '../src/web-router.css';

const log = (name: string) => (...values: unknown[]) => console.log(`[audio] ${name}`, ...values);
const audio: WebRouterAudio = {
  setMonitor: log('setMonitor'),
  setMonitorVolume: log('setMonitorVolume'),
  connectSoundCard: log('connectSoundCard'),
  connectSystemAudio: log('connectSystemAudio'),
  startPod33Generator: log('startPod33Generator'),
  stopPod33Generator: log('stopPod33Generator'),
  startBitBuddyGenerator: log('startBitBuddyGenerator'),
  stopBitBuddyGenerator: log('stopBitBuddyGenerator'),
  startTestGenerator: log('startTestGenerator'),
};

const router = new WebRouter(document.getElementById('router')!, {
  audio,
  onFlowHint: (flow) => console.log('[flow]', flow),
}).mount();

const tick = () => {
  const seconds = performance.now() / 1000;
  router.render({ vuDecibels: [-12 + 6 * Math.sin(seconds * 2.1), -12 + 6 * Math.sin(seconds * 1.7)] });
  requestAnimationFrame(tick);
};
tick();
