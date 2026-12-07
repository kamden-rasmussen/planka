import * as Y from 'yjs';

import {
  buildDocFromSnapshot,
  clearRange,
  createUndoManager,
  docToSnapshot,
  fillRange,
} from './sheet-doc';
import {
  buildRangeTsv,
  getBoundsRowIds,
  getBoundsSize,
  getRangeBounds,
  isInBounds,
} from './sheet-range';

const snapshot = () => ({
  columns: [
    { id: 'c1', name: 'Name', type: 'text', width: 100, options: [] },
    { id: 'c2', name: 'Done', type: 'checkbox', width: 100, options: [] },
    {
      id: 'c3',
      name: 'Tag',
      type: 'select',
      width: 100,
      options: [{ id: 'o1', name: 'Red' }],
    },
    { id: 'c4', name: 'Who', type: 'person', width: 100, options: [] },
  ],
  rows: [
    { id: 'r1', cells: { c1: 'a', c2: true, c3: 'o1', c4: 'u1' } },
    { id: 'r2', cells: { c1: 'b\tc', c2: false } },
    { id: 'r3', cells: { c1: 'd' } },
  ],
});

const makeDoc = () => {
  const doc = new Y.Doc();
  buildDocFromSnapshot(doc, snapshot());
  return doc;
};

const range = (ar, ac, fr, fc) => ({
  anchor: { rowId: ar, colId: ac },
  focus: { rowId: fr, colId: fc },
});

const columnIds = ['c1', 'c2', 'c3', 'c4'];

describe('range bounds', () => {
  test('normalizes direction', () => {
    const bounds = getRangeBounds(range('r3', 'c3', 'r1', 'c2'), ['r1', 'r2', 'r3'], columnIds);

    expect(bounds).toEqual({ top: 0, bottom: 2, left: 1, right: 2 });
    expect(isInBounds(bounds, 1, 2)).toBe(true);
    expect(isInBounds(bounds, 1, 3)).toBe(false);
  });

  test('uses the visible (sorted, filtered) row order', () => {
    const visible = ['r3', 'r1']; // r2 filtered out, r3 sorted first
    const bounds = getRangeBounds(range('r3', 'c1', 'r1', 'c1'), visible, columnIds);

    expect(getBoundsRowIds(bounds, visible)).toEqual(['r3', 'r1']);
    expect(getBoundsSize(bounds)).toBe(2);
    expect(getRangeBounds(range('r2', 'c1', 'r1', 'c1'), visible, columnIds)).toBeNull();
    expect(getRangeBounds(null, visible, columnIds)).toBeNull();
  });
});

describe('range TSV', () => {
  test('uses displayed values', () => {
    const { columns, rows } = snapshot();
    const bounds = getRangeBounds(range('r1', 'c1', 'r2', 'c4'), ['r1', 'r2'], columnIds);
    const tsv = buildRangeTsv(columns, rows, bounds, {
      users: [{ id: 'u1', name: 'Ann' }],
    });

    expect(tsv).toBe('a\tTRUE\tRed\tAnn\n"b\tc"\tFALSE\t\t');
  });
});

describe('fill and clear', () => {
  test('clear is one undo step and guarded for read-only', () => {
    const doc = makeDoc();
    const undoManager = createUndoManager(doc);

    expect(clearRange(doc, ['r1', 'r2'], ['c1', 'c2'], false)).toBe(0);
    expect(docToSnapshot(doc).rows[0].cells.c1).toBe('a');

    expect(clearRange(doc, ['r1', 'r2'], ['c1', 'c2'], true)).toBe(4);
    expect(docToSnapshot(doc).rows[0].cells).toEqual({ c3: 'o1', c4: 'u1' });

    undoManager.undo();
    expect(docToSnapshot(doc).rows[0].cells.c1).toBe('a');
    expect(docToSnapshot(doc).rows[1].cells.c1).toBe('b\tc');
    expect(undoManager.undoStack).toHaveLength(0);
  });

  test('fill coerces per column in one undo step', () => {
    const doc = makeDoc();
    const undoManager = createUndoManager(doc);

    expect(fillRange(doc, ['r1', 'r2', 'r3'], ['c1', 'c2'], 'true', {}, false)).toBe(0);
    expect(docToSnapshot(doc).rows[2].cells.c1).toBe('d');

    fillRange(doc, ['r1', 'r2', 'r3'], ['c1', 'c2'], 'true', {}, true);

    const { rows } = docToSnapshot(doc);

    expect(rows.map((row) => row.cells.c1)).toEqual(['true', 'true', 'true']);
    expect(rows.map((row) => row.cells.c2)).toEqual([true, true, true]);

    undoManager.undo();
    expect(docToSnapshot(doc).rows.map((row) => row.cells.c1)).toEqual(['a', 'b\tc', 'd']);
    expect(docToSnapshot(doc).rows[1].cells.c2).toBe(false);
  });
});
