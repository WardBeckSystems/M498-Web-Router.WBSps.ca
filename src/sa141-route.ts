/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * What the M488 SA141 feeds where, as the block diagram of the McCurdy 1977 catalog (page 18) draws it:
 *   - the `TELCO` key is a changeover on the TAPE input. Out: TAPE goes to the SOURCE `SEL`.'s TAPE position. Pressed:
 *     TAPE goes out to `TELCO` (the telephone line) and the TAPE position feeds nothing.
 *   - programme is what the SOURCE `SEL`. picks, through `PGM` GAIN, out on the line the OUTPUT `SEL`. stands on.
 *
 * Here the two lines and the telephone line are outputs of the Audio Tap's router (POST /api/router).
 *
 * Why a separate file: the routing is pure logic, with no page, so that node tests it (tools/check-sa141-route.mjs).
 * Used by: sa141.ts.
 */

/** What of the panel the routing reads. */
export interface RoutedPanel {
  telco: boolean;
  /** The flows of CART, TAPE and the input positions ('' = none picked). */
  cartFlow: string; tapeFlow: string; channelFlows: string[];
  /** The input selector's position, from 0. */
  inputSelect: number;
  /** The SOURCE `SEL`.: 0 the input selector, 1 CART, 2 TAPE. */
  selector: number;
  programmeGain: number;
  power: boolean;
  /** The OUTPUT `SEL`.: line 1, line 2, or 0 for OFF. */
  line: number;
  /** The router output of line 1 and of line 2, 0 for none. */
  lineOutputs: [number, number];
  /** The router output that is the telephone line, 0 for none. */
  telcoOutput: number;
}

/** What one router output gets. */
export interface Route { inputs: string[]; gain_decibels: number }

/** Gives the flow that feeds programme now ('' = none). With `TELCO` pressed the TAPE position has no input. */
export const programmeFlow = (panel: RoutedPanel): string =>
  panel.selector === 1 ? panel.cartFlow : panel.selector === 2 ? (panel.telco ? '' : panel.tapeFlow) : panel.channelFlows[panel.inputSelect] ?? '';

/**
 * Gives what each router output that the switcher drives gets now. Off, it drives none. Programme takes `PGM` GAIN;
 * the telephone line takes the TAPE input as it is.
 *
 * Why: sa141.ts sends these, and sets an output that is no longer here back to nothing at 0 decibels.
 */
export function routesOf(panel: RoutedPanel): Map<number, Route> {
  const routes = new Map<number, Route>();
  if (!panel.power) return routes;
  const lineOutput = panel.line ? panel.lineOutputs[panel.line - 1] ?? 0 : 0;
  const flow = programmeFlow(panel);
  if (lineOutput) routes.set(lineOutput, { inputs: flow ? [flow] : [], gain_decibels: panel.programmeGain });
  if (panel.telco && panel.telcoOutput && panel.telcoOutput !== lineOutput) routes.set(panel.telcoOutput, { inputs: panel.tapeFlow ? [panel.tapeFlow] : [], gain_decibels: 0 });
  return routes;
}
