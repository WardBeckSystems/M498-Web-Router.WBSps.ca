/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * Web Router, part 6 of 10: the API (Application Programming Interface) card: the request behind each control of the router.
 *
 * Why: the WebRouter class is one object, made of parts that extend one another, one job in each file (state.ts is the
 * first, ../web-router.ts the last). A part declares as abstract what a later part makes.
 * Acronyms: SDP (Session Description Protocol).
 */

import type { ApiTarget } from '../../../src/app/api-hover';
import { INPUTS, OUTPUTS, RECEIVERS, MXL_FLOW, METERS, OUT_POD33_LOW, IN_POD33, IN_BITBUDDY, IN_TAB, isPod33Row, isReceiverRow } from '../kit';
import { amsApiOf } from '../ams81';
import { RouterReceivers } from './receivers';
import { referenceFlow } from './constants';

/** The router up to here: the API (Application Programming Interface) card: the request behind each control of the router. Why: see the top of this file. */
export abstract class RouterApiCard extends RouterReceivers {
  /**
   * What a router control is on the Audio Tap, for the card a resting pointer opens (src/app/api-hover.ts): the grid,
   * the receivers tab and the hardware outputs. Null outside the router.
   *
   * Why: the API hover shows the call for each control.
   */
  protected apiOf(element: Element): ApiTarget | null {
    const hardwareTarget = this.hardware?.apiOf(element);
    if (hardwareTarget) return hardwareTarget;
    const htmlElement = element as HTMLElement;
    if (this.receiversElement?.contains(element)) return this.receiverApiOf(htmlElement);
    return this.container.contains(element) ? this.gridApiOf(htmlElement) : null;
  }

  /** The crosspoint grid and its input strips. Why: apiOf calls it for the grid. */
  private gridApiOf(element: HTMLElement): ApiTarget | null {
    const module = 'M498 Web Router';
    const does = 'Inputs down; the meter\'s INPUT 1–4 and the X67 transmitters across. One input per output.';
    const local = (control: string, value: string, path: string, range?: string): ApiTarget => ({ module, does, control, value, range, method: 'LOCAL', path });
    if (element.matches('button.wr-matrix-btn[data-row][data-col]')) {
      const row = +element.dataset.row!, column = +element.dataset.col!;
      const on = this.matrix[row][column], ok = this.canRoute(row, column);
      const control = `${INPUTS[row].tag} ${INPUTS[row].name} → ${OUTPUTS[column].tag}`;
      const value = !ok ? (this.daemonOnline ? 'not this input' : 'needs the TAP') : on ? 'made' : 'open';
      const flow = MXL_FLOW[column];
      if (column < METERS || !flow) {
        return { ...local(control, value, `the router's crosspoint grid: ${OUTPUTS[column].tag} is the meter's INPUT ${column + 1} key, in this page; not on the TAP`, 'one input per output; OFF empties it'),
          javascript: `xtmWebRouter.toggleCrosspoint(${row}, ${column})` };
      }
      // The transmitter carries its own source; the crosspoint tells the TAP what feeds it (SDP i=, its name)
      const after = on ? INPUTS.map((_, rowIndex) => rowIndex).filter((rowIndex) => rowIndex !== row && this.matrix[rowIndex][column] && this.canRoute(rowIndex, column)) : [row];
      return {
        module: `${OUTPUTS[column].tag} ${OUTPUTS[column].name}`, does: OUTPUTS[column].sub, control, value,
        range: 'one input per transmitter; the name it announces follows: {flow_id, name}',
        method: 'POST', path: '/api/aes67', body: { routed_from: { [flow]: after.map((rowIndex) => this.routedName(rowIndex)) } },
        read: `/api/aes67 → transmitters[flow_id="${flow}"].name, .sdp (i=)`,
      };
    }
    if (element.matches('[data-low-hz]')) {
      return {
        module: `${OUTPUTS[OUT_POD33_LOW].tag} ${OUTPUTS[OUT_POD33_LOW].name}`, does: OUTPUTS[OUT_POD33_LOW].sub,
        control: 'TONE', value: `${this.pod33LowHertz} Hz`, range: '400 | 100',
        method: 'POST', path: '/api/mxl/low_tone', body: { hz: this.pod33LowHertz === 400 ? 100 : 400 },
      };
    }
    if (element.matches('[data-open-flow]')) {
      const column = +element.dataset.openFlow!, flow = MXL_FLOW[column];
      if (!flow) return null;
      return {
        module: `${OUTPUTS[column].tag} ${OUTPUTS[column].name}`, does: OUTPUTS[column].sub,
        control: 'TRANSMITTER', value: this.tapTransmitters[flow]?.name ?? flow,
        method: 'GET', path: '/api/aes67', read: `/api/aes67 → transmitters[flow_id="${flow}"]`,
      };
    }
    if (element.matches('select[data-sc-pick]')) {
      const picker = element as HTMLSelectElement;
      return local('CH 1 DEVICE', picker.selectedOptions[0]?.textContent || 'Default input',
        "CH 1's sound card input, opened by this page's Web Audio (getUserMedia); not on the TAP", 'any audio input the browser offers');
    }
    const openReceiver = element.matches('[data-rx-open]') ? +element.dataset.rxInfo! : NaN;
    if (isReceiverRow(openReceiver)) return this.receiverApi(openReceiver, this.receiverChoice[openReceiver] ?? '');
    if (!element.matches('.wr-in-strip[data-in-idx]')) return null;
    const rowIndex = +element.dataset.inIdx!;
    const channel = INPUTS[rowIndex];
    const live = this.isInputLive(rowIndex) ? 'playing' : 'off';
    if (isPod33Row(rowIndex)) {
      const referenceIndex = rowIndex - IN_POD33;
      return {
        module: 'POD-33 Reference Tone', does: channel.sub, control: `${channel.tag} ${channel.name}`, value: this.pod33On[referenceIndex] ? 'playing' : 'off',
        range: 'restart: true plays it, false stops; channel stereo | left | right | invert',
        method: 'POST', path: '/api/test_tone', body: { ref: referenceIndex, ...this.toneBody({ ...this.pod33Configuration, ...this.pod33Outputs[referenceIndex] }), restart: true },
        read: `/api/test_tone → refs[${referenceIndex}].active, freq, level_db (its flow ${referenceFlow(referenceIndex)})`,
      };
    }
    if (rowIndex === IN_BITBUDDY) {
      return {
        module: 'M452S Bit Spitter', does: channel.sub, control: `${channel.tag} ${channel.name}`, value: this.bitBuddyEngaged ? 'on' : 'off',
        range: 'active: true plays, false stops; pattern sweep | tone | pink | white | brown | walk1s | prbs | minmax | file',
        method: 'POST', path: '/api/bitbuddy', body: this.bitBuddyPayload(), // the strip plays it (selectInput → setBitBuddy(true))
        read: '/api/bitbuddy → active, config',
      };
    }
    if (isReceiverRow(rowIndex)) return this.receiverApi(rowIndex, this.receiverChoice[rowIndex] ?? '');
    return local(`${channel.tag} ${channel.name}`, live, rowIndex === IN_TAB
      ? "plays the shared tab in this page's Web Audio (getDisplayMedia); shared, the page sends it to the TAP (POST /api/ingest/browser-tab, flow wbs-flow-browser-tab)"
      : "plays the sound card input in this page's Web Audio (getUserMedia); not on the TAP");
  }

  /** A receiver row: the stream it listens to (POST /api/receiver). Why: the API cards of the receivers use it. */
  private receiverApi(rowIndex: number, reference: string, control = 'STREAM'): ApiTarget {
    const channel = INPUTS[rowIndex], slot = RECEIVERS[rowIndex].slot, st = this.receiverStatus[rowIndex];
    const current = this.receiverChoice[rowIndex] ?? '';
    return {
      module: `${channel.tag} ${channel.name} receiver`, does: channel.sub, control,
      value: st?.active ? this.streamName(current) || current || 'listening' : 'nothing',
      range: 'kind aoip: an announced session, "addr:port/Nch/L24" or an SDP; kind mxl: a flow id; {slot, stop: true} stops it',
      method: 'POST', path: '/api/receiver', body: this.receiverBody(rowIndex, reference), read: `/api/receiver → ${slot}.point.ref`,
    };
  }

  /**
   * The Receivers tab: an RX-n's picker (POST /api/receiver on its slot receive<n>).
   *
   * Why: apiOf calls it for the receivers tab.
   */
  private receiverApiOf(element: HTMLElement): ApiTarget | null {
    const amsSlot = element.closest<HTMLElement>('[data-ams]')?.dataset.ams ?? element.closest<HTMLElement>('[data-ams-grid]')?.dataset.amsGrid;
    if (amsSlot && !element.matches('select, [data-rx8-alias], [data-rx8-ams]')) return amsApiOf(element, amsSlot, this.eightReceivers.name(+amsSlot.slice(2) - 1) ?? amsSlot, this.ams81[amsSlot]);
    if (!element.matches('select[data-rx8-pick]')) return null;
    const lineIndex = +element.dataset.rx8Pick!, value = (element as HTMLSelectElement).value;
    const line = this.eightReceivers.lines()[lineIndex];
    const slot = `rx${lineIndex + 1}`;
    const reference = value.startsWith('__') ? line?.reference ?? '' : value;
    return {
      module: `S482 audio monitor ${lineIndex + 1} (RX ${lineIndex + 1})`, does: `receives a stream on TAP slot ${slot}, folds it to stereo and sends the fold-down (flow wbs-rx${lineIndex + 1}-ams81)`,
      control: 'STREAM', value: line?.busy ? line.name : 'nothing',
      range: 'kind aoip: an announced session, "addr:port/Nch/L24" or an SDP; kind mxl: a flow id; {slot, stop: true} stops it',
      method: 'POST', path: '/api/receiver', body: reference ? { ...this.receiverBody(7, reference), slot } : { slot, stop: true }, read: `/api/receiver → ${slot}.point.ref`,
    };
  }
}
