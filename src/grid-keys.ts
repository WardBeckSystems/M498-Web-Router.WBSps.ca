/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The keyboard of the crosspoint grid: each grid (one per bucket) is ONE Tab stop, the arrows move inside it (XTM (Ward-Beck XTM console)
 * #180, product review 2026-12-18: 63 Tab stops from load to the first view key, the grid alone 24 of them).
 *
 * The keys of a grid: the input pickers (left), the outputs' OFF and masking tape (top), each crosspoint and its FALL
 * BACK key. ←/→ across a row (the outputs), ↑/↓ down a column (the inputs), Home/End the first / last of the row,
 * Ctrl+Home/End the first / last of the grid. Space or Enter presses the key in focus, as before. Tab leaves the grid
 * and comes back to the key last used (a roving tabindex: one key tabindex 0, the rest -1).
 *
 * Why a file of its own: one job, and it knows only the markup (table.wr-grid), not the router.
 * The model numbers in the grid (a hold opens the circuit board, src/modules/module-page.ts) stay Tab stops of their own.
 */

/** What the keyboard reaches in a grid: every control but the model numbers. */
const KEYS = 'button, select, [role="button"], [tabindex]';
const NOT = '.dv-m498-top *, .wbs-mod-top *, .mp-spot, .dm-hidden-select, .mtape-tools, .mtape-tools *, .mtape-in, .mtape-in *';

/** The key of each grid that the Tab lands on (the one last used). */
const current = new WeakMap<HTMLTableElement, HTMLElement>();

/** Gives the keys of `grid` that show and are enabled. */
function keysOf(grid: HTMLTableElement): HTMLElement[] {
  return [...grid.querySelectorAll<HTMLElement>(KEYS)].filter((key) =>
    !key.matches(NOT) && !(key as HTMLButtonElement).disabled && !key.closest('[hidden], .mtape-tools, .mtape-in') && key.checkVisibility());
}

/** Gives the place of a key: its row of the table, and its column (two to a cell: left to right in the cell). */
function placeOf(key: HTMLElement): { row: number; column: number } {
  const cell = key.closest<HTMLTableCellElement>('td, th');
  const tableRow = cell?.parentElement as HTMLTableRowElement | null;
  if (!cell || !tableRow) return { row: 0, column: 0 };
  // counted with the keys greyed out (an OFF with nothing to stop keeps its column: the tape stays over FALL BACK)
  const bounds = key.getBoundingClientRect().left;
  const before = [...cell.querySelectorAll<HTMLElement>(KEYS)].filter((other) => other !== key && !other.matches(NOT) && other.checkVisibility() && other.getBoundingClientRect().left < bounds).length;
  return { row: tableRow.rowIndex, column: cell.cellIndex * 2 + Math.min(1, before) };
}

/** Gives the key a Tab lands on: the last used, else the first crosspoint. */
function homeOf(grid: HTMLTableElement, all: HTMLElement[]): HTMLElement | undefined {
  const was = current.get(grid);
  if (was && all.includes(was)) return was;
  return all.find((key) => key.matches('.wr-matrix-btn[data-row]')) ?? all[0];
}

/** One key of the grid tabindex 0, every other -1. Written only when it differs. */
function rove(grid: HTMLTableElement, to?: HTMLElement): void {
  const all = keysOf(grid);
  const home = to && all.includes(to) ? to : homeOf(grid, all);
  if (home) current.set(grid, home);
  for (const key of grid.querySelectorAll<HTMLElement>(KEYS)) {
    if (key.matches(NOT)) continue;
    const want = key === home ? 0 : -1;
    if (key.tabIndex !== want) key.tabIndex = want;
  }
}

/** Gives the key `key` moves to from `from`, or null (the edge). */
function next(from: HTMLElement, key: string, control: boolean, all: HTMLElement[]): HTMLElement | null {
  const at = all.map((key) => ({ k: key, ...placeOf(key) }));
  const me = at.find((entry) => entry.k === from);
  if (!me) return null;
  const order = (left: { row: number; column: number }, right: { row: number; column: number }) => left.row - right.row || left.column - right.column;
  if (key === 'Home' || key === 'End') {
    const pool = (control ? at : at.filter((left) => left.row === me.row)).sort(order);
    return (key === 'Home' ? pool[0] : pool[pool.length - 1])?.k ?? null;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const step = key === 'ArrowRight' ? 1 : -1;
    const row = at.filter((left) => left.row === me.row && (left.column - me.column) * step > 0).sort((left, right) => (left.column - right.column) * step);
    return row[0]?.k ?? null;
  }
  // ↑/↓: the nearest row in that direction with a key in this output (the same key first: OFF over the crosspoint, the
  // tape over the FALL BACK key; the other when that one is greyed out)
  const step = key === 'ArrowDown' ? 1 : -1;
  const column = at.filter((left) => (left.row - me.row) * step > 0 && left.column >> 1 === me.column >> 1)
    .sort((left, right) => (left.row - right.row) * step || Math.abs(left.column - me.column) - Math.abs(right.column - me.column));
  return column[0]?.k ?? null;
}

const done = new WeakSet<HTMLElement>();
let tabHooked = false;

/**
 * Makes each crosspoint grid in `root` one Tab stop with the arrows inside. Safe to call again after a redraw.
 *
 * Why: the router's mount() calls it; a keyboard user reaches the view keys without walking every crosspoint.
 */
export function gridKeys(root: HTMLElement): void {
  root.querySelectorAll<HTMLTableElement>('table.wr-grid').forEach((grid) => {
    grid.setAttribute('role', 'grid');
    rove(grid);
  });
  if (!tabHooked) {
    tabHooked = true;
    // Before a Tab moves the focus: a key drawn since (a red screen made later, a tape written again) is not a stop
    document.addEventListener('keydown', (domEvent) => {
      if (domEvent.key !== 'Tab') return;
      document.querySelectorAll<HTMLTableElement>('table.wr-grid').forEach((grid) => { if (grid.isConnected) rove(grid, grid.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined); });
    }, true);
  }
  if (done.has(root)) return;
  done.add(root);
  // A key focused (a click, an arrow) is the grid's key from now on
  root.addEventListener('focusin', (domEvent) => {
    const grid = (domEvent.target as HTMLElement).closest<HTMLTableElement>('table.wr-grid');
    if (grid && keysOf(grid).includes(domEvent.target as HTMLElement)) rove(grid, domEvent.target as HTMLElement);
  });
  // The arrows, before a key's own (the red screen opens on ↓: here ↓ moves; Enter, Space, the Menu key open it)
  root.addEventListener('keydown', (domEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(domEvent.key) || domEvent.altKey || domEvent.metaKey || domEvent.shiftKey) return;
    const target = domEvent.target as HTMLElement;
    const grid = target.closest<HTMLTableElement>('table.wr-grid');
    if (!grid) return;
    const all = keysOf(grid);
    if (!all.includes(target)) return;
    domEvent.preventDefault();
    domEvent.stopPropagation();
    const to = next(target, domEvent.key, domEvent.ctrlKey, all);
    if (!to) return;
    rove(grid, to);
    to.focus();
  }, true);
}

/**
 * Gives the focus back to the grid when the key in focus goes away (OFF pressed: it greys out and drops the focus).
 *
 * Why: the keyboard keeps its place in the grid.
 */
export function keepGridFocus(gone: HTMLElement): void {
  const grid = gone.closest<HTMLTableElement>('table.wr-grid');
  if (!grid || document.activeElement !== document.body && document.activeElement !== gone) return;
  const all = keysOf(grid);
  if (all.includes(gone)) return;
  // the nearest key of the same column below it, else the grid's first
  const cell = gone.closest('td, th');
  const column = cell ? (cell as HTMLTableCellElement).cellIndex : -1;
  const to = all.find((key) => (key.closest('td, th') as HTMLTableCellElement | null)?.cellIndex === column && key.matches('.wr-matrix-btn[data-row]')) ?? homeOf(grid, all);
  if (!to) return;
  rove(grid, to);
  to.focus();
}
