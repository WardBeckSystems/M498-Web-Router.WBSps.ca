/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The keyboard of the crosspoint grid: each grid (one per bucket) is ONE Tab stop, the arrows move inside it (XTM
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
  return [...grid.querySelectorAll<HTMLElement>(KEYS)].filter((k) =>
    !k.matches(NOT) && !(k as HTMLButtonElement).disabled && !k.closest('[hidden], .mtape-tools, .mtape-in') && k.checkVisibility());
}

/** Gives the place of a key: its row of the table, and its column (two to a cell: left to right in the cell). */
function placeOf(k: HTMLElement): { r: number; c: number } {
  const cell = k.closest<HTMLTableCellElement>('td, th');
  const tr = cell?.parentElement as HTMLTableRowElement | null;
  if (!cell || !tr) return { r: 0, c: 0 };
  // counted with the keys greyed out (an OFF with nothing to stop keeps its column: the tape stays over FALL BACK)
  const x = k.getBoundingClientRect().left;
  const before = [...cell.querySelectorAll<HTMLElement>(KEYS)].filter((o) => o !== k && !o.matches(NOT) && o.checkVisibility() && o.getBoundingClientRect().left < x).length;
  return { r: tr.rowIndex, c: cell.cellIndex * 2 + Math.min(1, before) };
}

/** Gives the key a Tab lands on: the last used, else the first crosspoint. */
function homeOf(grid: HTMLTableElement, all: HTMLElement[]): HTMLElement | undefined {
  const was = current.get(grid);
  if (was && all.includes(was)) return was;
  return all.find((k) => k.matches('.wr-matrix-btn[data-row]')) ?? all[0];
}

/** One key of the grid tabindex 0, every other -1. Written only when it differs. */
function rove(grid: HTMLTableElement, to?: HTMLElement): void {
  const all = keysOf(grid);
  const home = to && all.includes(to) ? to : homeOf(grid, all);
  if (home) current.set(grid, home);
  for (const k of grid.querySelectorAll<HTMLElement>(KEYS)) {
    if (k.matches(NOT)) continue;
    const want = k === home ? 0 : -1;
    if (k.tabIndex !== want) k.tabIndex = want;
  }
}

/** Gives the key `key` moves to from `from`, or null (the edge). */
function next(from: HTMLElement, key: string, ctrl: boolean, all: HTMLElement[]): HTMLElement | null {
  const at = all.map((k) => ({ k, ...placeOf(k) }));
  const me = at.find((a) => a.k === from);
  if (!me) return null;
  const order = (a: { r: number; c: number }, b: { r: number; c: number }) => a.r - b.r || a.c - b.c;
  if (key === 'Home' || key === 'End') {
    const pool = (ctrl ? at : at.filter((a) => a.r === me.r)).sort(order);
    return (key === 'Home' ? pool[0] : pool[pool.length - 1])?.k ?? null;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const d = key === 'ArrowRight' ? 1 : -1;
    const row = at.filter((a) => a.r === me.r && (a.c - me.c) * d > 0).sort((a, b) => (a.c - b.c) * d);
    return row[0]?.k ?? null;
  }
  // ↑/↓: the nearest row in that direction with a key in this output (the same key first: OFF over the crosspoint, the
  // tape over the FALL BACK key; the other when that one is greyed out)
  const d = key === 'ArrowDown' ? 1 : -1;
  const col = at.filter((a) => (a.r - me.r) * d > 0 && a.c >> 1 === me.c >> 1)
    .sort((a, b) => (a.r - b.r) * d || Math.abs(a.c - me.c) - Math.abs(b.c - me.c));
  return col[0]?.k ?? null;
}

const done = new WeakSet<HTMLElement>();
let tabHooked = false;

/**
 * Makes each crosspoint grid in `root` one Tab stop with the arrows inside. Safe to call again after a redraw.
 *
 * Why: the router's mount() calls it; a keyboard user reaches the view keys without walking every crosspoint.
 */
export function gridKeys(root: HTMLElement): void {
  root.querySelectorAll<HTMLTableElement>('table.wr-grid').forEach((g) => {
    g.setAttribute('role', 'grid');
    rove(g);
  });
  if (!tabHooked) {
    tabHooked = true;
    // Before a Tab moves the focus: a key drawn since (a red screen made later, a tape written again) is not a stop
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      document.querySelectorAll<HTMLTableElement>('table.wr-grid').forEach((g) => { if (g.isConnected) rove(g, g.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined); });
    }, true);
  }
  if (done.has(root)) return;
  done.add(root);
  // A key focused (a click, an arrow) is the grid's key from now on
  root.addEventListener('focusin', (e) => {
    const g = (e.target as HTMLElement).closest<HTMLTableElement>('table.wr-grid');
    if (g && keysOf(g).includes(e.target as HTMLElement)) rove(g, e.target as HTMLElement);
  });
  // The arrows, before a key's own (the red screen opens on ↓: here ↓ moves; Enter, Space, the Menu key open it)
  root.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key) || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.target as HTMLElement;
    const g = t.closest<HTMLTableElement>('table.wr-grid');
    if (!g) return;
    const all = keysOf(g);
    if (!all.includes(t)) return;
    e.preventDefault();
    e.stopPropagation();
    const to = next(t, e.key, e.ctrlKey, all);
    if (!to) return;
    rove(g, to);
    to.focus();
  }, true);
}

/**
 * Gives the focus back to the grid when the key in focus goes away (OFF pressed: it greys out and drops the focus).
 *
 * Why: the keyboard keeps its place in the grid.
 */
export function keepGridFocus(gone: HTMLElement): void {
  const g = gone.closest<HTMLTableElement>('table.wr-grid');
  if (!g || document.activeElement !== document.body && document.activeElement !== gone) return;
  const all = keysOf(g);
  if (all.includes(gone)) return;
  // the nearest key of the same column below it, else the grid's first
  const cell = gone.closest('td, th');
  const col = cell ? (cell as HTMLTableCellElement).cellIndex : -1;
  const to = all.find((k) => (k.closest('td, th') as HTMLTableCellElement | null)?.cellIndex === col && k.matches('.wr-matrix-btn[data-row]')) ?? homeOf(g, all);
  if (!to) return;
  rove(g, to);
  to.focus();
}
