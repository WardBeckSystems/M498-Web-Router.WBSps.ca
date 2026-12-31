/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 3 of 10: the Audio Tap client: the watch on the Tap, what the router sends it and what it reads back.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: SDP (Session Description Protocol), SAP (Session Announcement Protocol), MXL (Media eXchange Layer), XTM (Ward-Beck XTM console).
 */

import type { BitBuddySettings } from '../types';
import { isShown } from '../../../src/modules/visible-loop';
import { onTapLink } from '../../../src/core/local-network';
import { INPUTS, RECEIVERS, OUT_SPEAKERS, OUT_CUE, IN_POD33, IN_BITBUDDY, IN_SOUNDCARD, isPod33Row, OUT_ROUTER, ROUTER_OUTPUTS, ROW_FLOW, TAB_FLOW } from '../kit';
import { type ReceiverStream, shortAge } from '../receiver';
import { RouterGenerators } from './generators';
import { FLOW_MASTER, referenceFlow, FLOW_BITS } from './constants';

/** The router up to here: the Audio Tap client: the watch on the Tap, what the router sends it and what it reads back. Why: see the top of this file. */
export abstract class RouterTapClient extends RouterGenerators {
  /**
   * Tell the TAP what router output `col` takes (the input on it, or nothing). Why: the Tap makes the routes of the `RTR`
   * outputs.
   */
  protected sendRouter(column: number): void {
    const row = this.matrix.findIndex((matrixRow) => matrixRow[column]);
    const flow = row >= 0 ? ROW_FLOW(row) : null;
    this.routerTap[column - OUT_ROUTER] = flow;
    this.post('/api/router', { out: column - OUT_ROUTER + 1, inputs: flow ? [flow] : [] });
    this.syncTabUplink();
  }

  /**
   * Sends the shared tab to the Tap while the Tap is online (see `tabUplink`), else stops it.
   *
   * Why: the Tap must have the shared tab while the router or a module uses it.
   */
  private syncTabUplink(): void {
    this.tabUplink.sync(this.daemonOnline ? this.audio?.tabStream?.() ?? null : null);
  }

  /**
   * The TAP's word on the router outputs: a crosspoint another page made shows here (an input sharing a flow with  the
   * one shown, reference 1 … 4, keeps the one shown).
   *
   * Why: each page shows the same routes.
   */
  private readRouter(reply: any): void {
    const outputs: any[] = Array.isArray(reply?.outputs) ? reply.outputs : [];
    // the `RTR` keys come alive (or go) with the TAP's router: redrawn when that changes, not on the next route
    let moved = this.routerOnline !== outputs.length > 0;
    this.routerOnline = outputs.length > 0;
    outputs.slice(0, ROUTER_OUTPUTS).forEach((output, outputIndex) => {
      const column = OUT_ROUTER + outputIndex, flow: string | null = output?.inputs?.[0] ?? null;
      this.routerTap[outputIndex] = flow;
      const currentRow = this.matrix.findIndex((matrixRow) => matrixRow[column]);
      if ((currentRow >= 0 ? ROW_FLOW(currentRow) : null) === flow) return;
      const row = flow ? INPUTS.findIndex((_, rowIndex) => ROW_FLOW(rowIndex) === flow) : -1;
      this.matrix.forEach((matrixRow, rowIndex) => { matrixRow[column] = rowIndex === row; });
      moved = true;
    });
    if (moved) this.refresh();
    this.syncTabUplink();
  }

  /**
   * Tell the TAP any transmitter name that changed (its SDP, SAP and Bonjour follow).
   *
   * Why: the SDP, SAP and Bonjour names follow the routes.
   */
  protected syncTransmitterNames(): void {
    if (!this.daemonOnline) return;
    // what feeds each flow: the TAP writes it into the SDP (i=) and re-announces on a change
    const from = this.routedFrom();
    const key = JSON.stringify(from);
    if (key !== this.sentRoutedFrom) {
      this.sentRoutedFrom = key;
      this.postAes({ routed_from: from });
    }
    // a name goes to the TAP only when this page's own name for it changes (user, 2026-12-07: "exactly"): not each
    // time the TAP's differs, so two pages (or a TAP that shortens a name) never post it back and forth
    for (const [flow, name] of Object.entries(this.transmitterNames())) {
      const transmitter = this.tapTransmitters[flow];
      if (!transmitter || transmitter.name === null) continue; // an older TAP takes no names
      if (this.sentNames.get(flow) === name) continue;
      this.sentNames.set(flow, name);
      if (transmitter.name === name) continue;
      transmitter.name = name;
      this.postAes({ flow_id: flow, name });
    }
  }

  /**
   * The TAP went away: stop every generator, drop the routes it carried, back to tab / sound card.
   *
   * Why: without the Tap the router has only the tab and the sound card.
   */
  private goOffline(): void {
    this.daemonOnline = false;
    this.audio?.stopPod33Generator();
    if (this.bitBuddyEngaged) { this.bitBuddyEngaged = false; this.audio?.stopBitBuddyGenerator(); }
    this.matrix.forEach((matrixRow, rowIndex) => matrixRow.forEach((on, columnIndex) => { if (on && !this.canRoute(rowIndex, columnIndex)) matrixRow[columnIndex] = false; }));
    if (this.activeInput >= IN_POD33) this.selectInput(IN_SOUNDCARD);
    this.syncMonitor();
    this.refresh();
  }

  /**
   * Polls the Tap: the Bit Buddy and the POD-33 (so that each page shows and controls the one shared generator), the
   * transmitters, the MXL flows, the receivers and the router.
   *
   * Why: the page must follow the Tap: its generators, transmitters, streams and receivers.
   */
  protected watchDaemon(): void {
    if (this.daemonTimer !== null) return;
    const poll = () => {
      fetch(`${this.daemonUrl}/api/bitbuddy`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((st: { active?: boolean; 'config'?: { pattern?: string }; test_tone?: { active?: boolean } }) => {
          const wasOnline = this.daemonOnline;
          this.daemonOnline = true;
          if (!wasOnline) { this.syncMonitor(); this.refresh(); this.pushReferences(); } // the full router (and the speakers through hardware output 1) come back; the references as this page has them
          // The daemon took over: silence the browser copy so it is only heard once.
          if (!wasOnline) this.audio?.stopBitBuddyGenerator();
          const pat = st['config']?.pattern as BitBuddySettings['pattern'] | undefined;
          const patChanged = !!pat && pat !== this.bitBuddyConfiguration.pattern;
          if (patChanged) this.bitBuddyConfiguration.pattern = pat!;
          if (Date.now() - this.bbLocalAt < 2000) return;
          if (!!st.active !== this.bitBuddyEngaged) this.applyBitBuddy(!!st.active);
          else if (patChanged) this.refresh();
        })
        .catch(() => {
          if (!this.daemonOnline) return;
          this.goOffline();
        });
    };
    const pollReceivers = () => {
      // The TAP's AES67 transmitters: their names follow what is routed into them
      // Only the four keys read here: the whole answer is about 330 kilobytes with the SDPs (XTM#42).
      fetch(`${this.daemonUrl}/api/aes67?fields=flow_id,name,multicast_ip,port`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const transmitters: any[] = Array.isArray(reply?.transmitters) ? reply.transmitters : [];
          this.tapTransmitters = Object.fromEntries(transmitters.map((transmitter) => [String(transmitter.flow_id), { name: typeof transmitter.name === 'string' ? transmitter.name : null, address: `${transmitter.multicast_ip}:${transmitter.port}` }]));
          this.syncTransmitterNames();
        })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/aoip/multicast`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const sessions: any[] = reply?.sap?.sessions ?? [];
          this.announcedStreams = sessions
            .filter((stream) => stream.multicast_ip && !stream.deleted && !stream.own) // never offer this TAP's own transmitters (a loop)
            .map((stream) => ({ id: String(stream.session_name || stream.id), name: String(stream.session_name || stream.id), address: `${stream.multicast_ip}:${stream.port}` }))
            .sort((first, second) => first.name.localeCompare(second.name));
          this.renderReceivers();
        })
        .catch(() => {});
      // Every audio flow in every MXL domain, nested ones too (a CBC (Canadian Broadcasting Corporation) file player's clip-player-audio): /api/mxl's
      // domains, not /api/status (685 kilobytes, the same domains three times over; 2026-12-11 network capture). Only the keys read
      // below: the whole /api/mxl is 228 kilobytes and new on every tick for its write heads (2.27 MB/s through the stream,
      // XTM#42, 2026-12-18); these are about 50 kilobytes and change only when a flow comes, goes or ages. A Tap from before
      // fields= sends the whole answer, which reads the same.
      fetch(`${this.daemonUrl}/api/mxl?fields=flow_id,id,label,format,media_type,home,age_sec,active`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          const own = new Set([...Object.values(RECEIVERS).flatMap((receiver) => [receiver.flow, receiver.receive]), TAB_FLOW]); // the tab's own flow is channel 2 already
          const seen = new Set<string>();
          const out: ReceiverStream[] = [];
          for (const [label, dom] of Object.entries<any>(reply?.domains ?? {})) {
            for (const flow of dom?.flows ?? []) {
              const id = String(flow?.flow_id ?? flow?.id ?? '');
              const audio = /audio/.test(String(flow?.format ?? flow?.media_type ?? ''));
              if (!id || !audio || own.has(id) || seen.has(id) || flow.home === false) continue; // a receiver's own flow would loop
              seen.add(id);
              out.push({
                id: `mxl:${id}`, name: String(flow.label || id), address: String(dom?.label || label), mxl: true,
                age: typeof flow.age_sec === 'number' ? shortAge(flow.age_sec) : undefined, idle: flow.active === false,
              });
            }
          }
          this.mxlStreams = out;
          this.renderReceivers();
        })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/router`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => this.readRouter(reply))
        .catch(() => { if (this.routerOnline) { this.routerOnline = false; this.refresh(); } });
      fetch(`${this.daemonUrl}/api/testpoint`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => { const point = reply?.point; this.meterPoint = point?.kind && point.ref != null ? `${point.kind}|${point.ref}` : ''; this.renderReceivers(); })
        .catch(() => {});
      fetch(`${this.daemonUrl}/api/receiver`, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((reply) => {
          for (const [row, receiver] of Object.entries(RECEIVERS)) {
            const st = reply?.[receiver.slot];
            const point = st?.point;
            const reference = point?.ref == null ? undefined : point.kind === 'mxl' ? `mxl:${point.ref}` : String(point.ref);
            this.receiverStatus[+row] = { active: !!st?.active, kind: point?.kind, status: point?.status, error: point?.error, hint: point?.hint, source: point?.source, reference: reference, channels: typeof point?.channel_count === 'number' ? point.channel_count : undefined, labels: Array.isArray(point?.channel_labels) ? point.channel_labels.map(String) : undefined };
            if (st?.active && reference && !this.receiverChoice[+row]) this.receiverChoice[+row] = reference;
            // Always listening: a chosen stream the TAP is not receiving (restart, reload) is started
            if (!st?.active && this.receiverChoice[+row] && Date.now() - (this.receiverStartedAt[+row] ?? 0) > 10000) {
              this.receiverStartedAt[+row] = Date.now();
              this.startReceiver(+row);
            }
          }
          this.eightReceivers.status(reply);
          this.renderReceivers();
          this.renderAms();
        })
        .catch(() => {});
      if (this.receiversElement && isShown(this.receiversElement)) {
        fetch(`${this.daemonUrl}/api/ams81`, { cache: 'no-store' })
          .then((response) => (response.ok ? response.json() : Promise.reject()))
          .then((reply) => { this.ams81 = reply ?? {}; this.renderAms(); })
          .catch(() => {});
      }
    };
    poll();
    pollReceivers();
    // Lazy flow (user, 2026-12-07: "ditto no bit buddy"): the Bit Buddy is asked for only while something showing it
    // is on screen (the router, its receivers, the XTM-4, the M452S); otherwise the flow's own line says whether the
    // TAP is there, and an offline TAP is looked for every 7th tick (10.5 s).
    // A flow that drops is a question, not an answer: the router goes to the tab and sound card only when the TAP itself
    // does not answer (within 10 s: a busy computer answers slowly). Why: a flow that dropped and came back flipped the
    // router between its 4 channels and the full TAP each second while the computer was loaded (user, 2026-12-20).
    onTapLink((online) => {
      if (online || !this.daemonOnline) return;
      fetch(`${this.daemonUrl}/api/version`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        .then((response) => { if (!response.ok) throw new Error(String(response.status)); })
        .catch(() => { if (this.daemonOnline) this.goOffline(); });
    });
    this.daemonTimer = window.setInterval(() => {
      const shown = isShown(this.container) || (!!this.receiversElement && isShown(this.receiversElement))
        || ['visualizerStage', 'btnToggleBitSpitter'].some((identifier) => isShown(document.getElementById(identifier)));
      // shown: every other tick (3 s; user, 2026-12-09: "why so many calls")
      ++this.bbIdle;
      if ((shown && this.bbIdle % 2 === 0) || (!this.daemonOnline && this.bbIdle % 7 === 0)) poll(); if (this.container.offsetParent !== null) this.renderWhat(); // the receivers' and transmitters' lists only while a router, its receivers or the transmitters show
      if (isShown(this.container) || (!!this.receiversElement && isShown(this.receiversElement)) || isShown(document.getElementById('mxlStage'))) pollReceivers();
      this.syncTabUplink(); // the tab shared or unshared, the TAP gone: no network, only a look
    }, 1500);
  }

  /**
   * Set the speaker level (0…1); the -20 decibels dim still applies on top. Why: the strip fader and Settings → Monitor
   * Volume set it.
   */
  setSpeakerLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, isFinite(level) ? level : this.speakerLevel));
    if (clamped === this.speakerLevel) return;
    this.speakerLevel = clamped;
    this.audio?.setMonitorVolume(this.monitorGain());
    this.refresh();
  }

  /**
   * Re-derive the physical monitor (speakers) state from the matrix. Why: the speakers and Cue/HP follow the routes.
   */
  protected syncMonitor(): void {
    if (!this.audio) return;
    // Speakers: through the TAP's hardware output 1 bus when it runs (the hardware tab picks the card)
    this.audio.setMonitorSink?.(this.daemonOnline);
    const active = this.activeInput;
    const on =
      this.matrix[active][OUT_SPEAKERS] ||
      INPUTS.some((_, rowIndex) => isPod33Row(rowIndex) && this.pod33On[rowIndex - IN_POD33] && this.matrix[rowIndex][OUT_SPEAKERS]) ||
      (this.bitBuddyEngaged && this.matrix[IN_BITBUDDY][OUT_SPEAKERS]);
    this.audio.setMonitor(on && !this.outMutes[OUT_SPEAKERS], this.monitorGain());
    // Cue / HP is its own output (the TAP's hardware output 2), not a second way onto the speakers
    const cue = !this.externalSource && this.matrix[active][OUT_CUE] && !this.outMutes[OUT_CUE];
    if (cue !== this.cueOn) { this.cueOn = cue; this.audio.setCue?.(cue); }
  }

  /**
   * After any route or generator change: check what the TAP is actually doing against what the router asked for, and
   * re-send whatever did not take (twice: right away and once the TAP's workers have had time to start). The router's
   * word wins here.
   *
   * Why: a change can fail to take in the Tap.
   */
  protected kick(): void {
    for (const timer of this.kickTimers) clearTimeout(timer);
    this.kickTimers = [400, 1600].map((delay) => window.setTimeout(() => void this.reconcile(), delay));
  }

  /**
   * Compares the Tap with the router and sends again what did not take (see `kick`). Why: the Tap must do what the
   * router asked.
   */
  protected async reconcile(): Promise<void> {
    if (this.daemonOnline) {
      try {
        const st = await fetch(`${this.daemonUrl}/api/bitbuddy`, { cache: 'no-store' }).then((response) => response.json());
        // each reference against the TAP's: on / off, listened to, its setting
        const references: Record<string, unknown>[] = st?.test_tone?.refs ?? [];
        this.pod33Outputs.forEach((_, outputIndex) => {
          const sent = references[outputIndex], settings = { ...this.pod33Configuration, ...this.pod33Outputs[outputIndex] };
          if (!sent) return;
          const wrong = !!sent.active !== this.pod33On[outputIndex] || !!sent.listen !== this.listening(outputIndex) || (this.pod33On[outputIndex] && (
            sent.freq !== settings.freq || (sent.freq_r ?? null) !== (settings.freqR ?? null) || sent.level_db !== settings.levelDb || sent.channel !== settings.channelMode
            || sent.beep_hz !== (settings.beep ?? 0) || !!sent.beep_left !== !!settings.beepLeft || (sent.pps ?? 0) !== (settings.pps ?? 0)
            // an older Tap has no `identity` in its reply: it cannot play a pattern, and is not asked again and again
            || (sent.identity !== undefined && sent.identity !== (settings.identity ?? 'none'))));
          if (wrong) { console.info(`[router] POD-33 REF ${outputIndex + 1} out of step with the TAP: re-sent`); this.sendReference(outputIndex); }
        });
        if (!!st?.active !== this.bitBuddyEngaged) {
          console.info('[router] Bit Spitter out of step with the TAP: re-sent');
          this.post('/api/bitbuddy', this.bitBuddyEngaged ? { ...this.bitBuddyPayload(), restart: true } : { active: false });
        }
        this.bbLocalAt = Date.now(); // the next poll does not undo this
      } catch { /* the poll notices the TAP going away */ }
    }
    this.syncMonitor();
    this.hintFlow();
    this.refresh();
  }

  /**
   * Tells the host which flow plays now (the Bit Spitter, a reference or the master bus). Why: the meters read the flow of
   * what plays.
   */
  protected hintFlow(): void {
    const referenceIndex = isPod33Row(this.activeInput) ? this.activeInput - IN_POD33 : -1;
    const flow = this.bitBuddyEngaged && (this.activeInput === IN_BITBUDDY || referenceIndex < 0)
      ? FLOW_BITS
      : referenceIndex >= 0 && this.pod33On[referenceIndex] ? referenceFlow(referenceIndex) : FLOW_MASTER;
    this.onFlowHint?.(flow);
  }

  // Declared here, made in a later part of the router.
  abstract readonly container: HTMLElement;
  protected abstract renderWhat(): void;
  abstract selectInput(rowIndex: number): void;
  protected abstract startReceiver(rowIndex: number): void;
  protected abstract renderAms(): void;
  protected abstract renderReceivers(): void;
}
