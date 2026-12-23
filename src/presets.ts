/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The routing presets of the router (broadcast, pod33, bitbuddy, all) and the copy of a matrix.
 *
 * Why a separate file: the presets are data, apart from the router (web-router.ts), which applies them
 * (`applyPreset`, the start state).
 */

import { OUTPUTS, RECEIVERS, IN_POD33, POD33_OUTPUTS } from './kit';

/**
 * The presets as written, with one POD-33 row and no receiver rows: broadcast, pod33, bitbuddy, all.
 *
 * Why: a preset is short to write in this form. `PRESETS` expands it to the rows of the router.
 */
const PRESETS_4ROW: Record<string, { matrix: boolean[][]; select?: number }> = {
  broadcast: {
    select: 1,
    matrix: [
      [false, false, false, false, false, false, false, false, false, false],
      [false, false, false, false, true, false, false, false, false, false],
      [false, false, false, false, true, false, false, true, false, false],
      [false, false, false, false, true, false, false, false, false, true],
    ],
  },
  pod33: {
    select: 2,
    matrix: [
      [false, false, false, false, false, false, false, false, false, false],
      [false, false, false, false, true, false, false, false, false, false],
      [false, false, false, false, true, true, true, true, false, false],
      [false, false, false, false, true, false, false, false, false, true],
    ],
  },
  bitbuddy: {
    select: 3,
    matrix: [
      [false, false, false, false, false, false, false, false, false, false],
      [false, false, false, false, true, false, false, false, false, false],
      [false, false, false, false, true, false, false, true, false, false],
      [false, false, false, false, true, true, true, false, false, true],
    ],
  },
  all: {
    matrix: Array.from({ length: 4 }, () => [false, false, false, false, true, false, false, true, false, true]),
  },
};

/** Gives the matrix with all four POD-33 rows: `REF` 1 takes the routes of the one row, `REF` 2 … 4 start unrouted. Why: the presets have one POD-33 row. */
const expandPod33 = (matrix: boolean[][]): boolean[][] => [
  ...matrix.slice(0, IN_POD33 + 1),
  ...Array.from({ length: POD33_OUTPUTS - 1 }, () => new Array(matrix[0].length).fill(false)),
  ...matrix.slice(IN_POD33 + 1),
];
/** Gives the row of a preset's selected input in the expanded matrix. Why: the rows after the POD-33 move down. */
const toRow = (row: number | undefined) => (row === undefined || row <= IN_POD33 ? row : row + POD33_OUTPUTS - 1);
/** Gives the matrix with the receiver rows added, unrouted. Why: the presets have no receiver rows. */
const withReceive = (matrix: boolean[][]): boolean[][] => [...matrix, ...Object.keys(RECEIVERS).map(() => new Array(matrix[0].length).fill(false))];
/** The presets of the router, expanded to all its rows. Why: `applyPreset` and the start state use them. */
export const PRESETS: Record<string, { matrix: boolean[][]; select?: number }> = Object.fromEntries(
  Object.entries(PRESETS_4ROW).map(([key, preset]) => [key, { matrix: withReceive(expandPod33(preset.matrix)), select: toRow(preset.select) }]),
);

/** Gives a copy of a matrix, each row filled out to the number of outputs. Why: a preset must not change when the router changes its matrix. */
export const cloneMatrix = (matrix: boolean[][]) => matrix.map((row) => [...row, ...new Array(Math.max(0, OUTPUTS.length - row.length)).fill(false)]);
