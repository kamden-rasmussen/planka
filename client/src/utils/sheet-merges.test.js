import * as Y from 'yjs';

import {
  buildDocFromSnapshot,
  createUndoManager,
  deleteColumn,
  deleteRow,
  docToSnapshot,
  mergeCells,
  moveRow,
  setRowsHidden,
  unmergeCells,
} from './sheet-doc';
import {
  expandBounds,
  getMergeLayout,
  getMoveTarget,
  getOverlappingMergeIds,
} from './sheet-merges';

const rowIds = ['r1', 'r2', 'r3', 'r4'];
const columnIds = ['c1', 'c2', 'c3'];

const createDoc = () => {
  const doc = new Y.Doc();

  buildDocFromSnapshot(doc, {
    columns: columnIds.map((id) => ({ id, name: id, type: 'text', width: 100, options: [] })),
    rows: rowIds.map((id) => ({
      id,
      cells: Object.fromEntries(columnIds.map((columnId) => [columnId, `${id}${columnId}`])),
    })),
  });

  return doc;
};

const merge = (id, rowId, columnId, endRowId, endColumnId) => ({
  id,
  rowId,
  columnId,
  endRowId,
  endColumnId,
});

describe('sheet-doc hidden rows and merges', () => {
  test('hides and shows rows, in the snapshot and with undo', () => {
    const doc = createDoc();
    const undoManager = createUndoManager(doc);

    setRowsHidden(doc, ['r2', 'r3'], true);

    expect(docToSnapshot(doc).rows.map((row) => !!row.hidden)).toEqual([false, true, true, false]);

    undoManager.stopCapturing();
    setRowsHidden(doc, ['r2'], false);
    expect(docToSnapshot(doc).rows.map((row) => !!row.hidden)).toEqual([false, false, true, false]);

    undoManager.undo();
    expect(docToSnapshot(doc).rows[1].hidden).toBe(true);

    deleteRow(doc, 'r2');
    expect(doc.getMap('hiddenRows').has('r2')).toBe(false);
  });

  test('merges keep the top-left value, and undo brings the rest back', () => {
    const doc = createDoc();
    const undoManager = createUndoManager(doc);

    const id = mergeCells(doc, ['r1', 'r2'], ['c1', 'c2']);
    const snapshot = docToSnapshot(doc);

    expect(snapshot.merges).toEqual([merge(id, 'r1', 'c1', 'r2', 'c2')]);
    expect(snapshot.rows[0].cells).toEqual({ c1: 'r1c1', c3: 'r1c3' });
    expect(snapshot.rows[1].cells).toEqual({ c3: 'r2c3' });

    undoManager.undo();
    expect(docToSnapshot(doc).merges).toBeUndefined();
    expect(docToSnapshot(doc).rows[1].cells.c2).toBe('r2c2');
  });

  test('round-trips through a snapshot, and drops merges of deleted rows or columns', () => {
    const doc = createDoc();

    mergeCells(doc, ['r1', 'r2'], ['c1']);
    mergeCells(doc, ['r3'], ['c2', 'c3']);
    setRowsHidden(doc, ['r4'], true);

    const copy = new Y.Doc();
    buildDocFromSnapshot(copy, docToSnapshot(doc));
    expect(docToSnapshot(copy)).toEqual(docToSnapshot(doc));

    deleteRow(doc, 'r2');
    deleteColumn(doc, 'c3');
    expect(docToSnapshot(doc).merges).toBeUndefined();
  });

  test('unmerges', () => {
    const doc = createDoc();
    const id = mergeCells(doc, ['r1'], ['c1', 'c2']);

    unmergeCells(doc, [id]);
    expect(docToSnapshot(doc).merges).toBeUndefined();
  });

  test('a merge follows a moved corner row', () => {
    const doc = createDoc();

    mergeCells(doc, ['r1', 'r2'], ['c1']);
    moveRow(doc, 'r2', 3);

    const { merges, rows } = docToSnapshot(doc);
    const layout = getMergeLayout({
      merges,
      rowIds: rows.map((row) => row.id),
      visibleRowIds: rows.map((row) => row.id),
      columnIds,
      isViewActive: false,
    });

    // r1, r3, r4, r2: the block now runs over all four rows
    expect(layout.blocks).toEqual([
      { mergeId: merges[0].id, top: 0, bottom: 3, left: 0, right: 0 },
    ]);
  });
});

describe('sheet-merges', () => {
  const merges = [merge('m1', 'r1', 'c1', 'r3', 'c2'), merge('m2', 'r4', 'c2', 'r4', 'c3')];

  test('lays merges out over the visible rows', () => {
    const layout = getMergeLayout({
      merges,
      rowIds,
      visibleRowIds: ['r1', 'r3', 'r4'], // r2 hidden
      columnIds,
      isViewActive: false,
    });

    expect(layout.blocks).toEqual([
      { mergeId: 'm1', top: 0, bottom: 1, left: 0, right: 1 },
      { mergeId: 'm2', top: 2, bottom: 2, left: 1, right: 2 },
    ]);
    expect(layout.blockAt(1, 1).mergeId).toBe('m1');
    expect(layout.blockAt(2, 0)).toBeNull();
  });

  test('shows merges that span rows unmerged while a view is active', () => {
    const layout = getMergeLayout({
      merges,
      rowIds,
      visibleRowIds: ['r4', 'r1'],
      columnIds,
      isViewActive: true,
    });

    expect(layout.blocks).toEqual([{ mergeId: 'm2', top: 0, bottom: 0, left: 1, right: 2 }]);
  });

  test('skips a merge with every row hidden, and one that overlaps an earlier merge', () => {
    const layout = getMergeLayout({
      merges: [...merges, merge('m3', 'r2', 'c2', 'r2', 'c3')],
      rowIds,
      visibleRowIds: ['r2', 'r3'],
      columnIds,
      isViewActive: false,
    });

    expect(layout.blocks.map((block) => block.mergeId)).toEqual(['m1']);
  });

  test('finds overlapping merges and expands a range over merged blocks', () => {
    expect(
      getOverlappingMergeIds(merges, rowIds, columnIds, { top: 3, bottom: 3, left: 0, right: 1 }),
    ).toEqual(['m2']);

    const blocks = [
      { top: 0, bottom: 1, left: 0, right: 1 },
      { top: 2, bottom: 3, left: 1, right: 2 },
    ];

    expect(expandBounds({ top: 1, bottom: 2, left: 1, right: 1 }, blocks)).toEqual({
      top: 0,
      bottom: 3,
      left: 0,
      right: 2,
    });
  });

  test('moves the active cell into and out of merged blocks', () => {
    const layout = getMergeLayout({
      merges,
      rowIds,
      visibleRowIds: rowIds,
      columnIds,
      isViewActive: false,
    });

    const size = { rows: 4, columns: 3 };

    expect(getMoveTarget(layout, 0, 0, 1, 0, size)).toEqual({ rowIndex: 3, columnIndex: 0 });
    expect(getMoveTarget(layout, 0, 0, 0, 1, size)).toEqual({ rowIndex: 0, columnIndex: 2 });
    expect(getMoveTarget(layout, 3, 0, -1, 0, size)).toEqual({ rowIndex: 0, columnIndex: 0 });
    expect(getMoveTarget(layout, 3, 0, 0, 1, size)).toEqual({ rowIndex: 3, columnIndex: 1 });
    expect(getMoveTarget(layout, 3, 1, 0, 1, size)).toEqual({ rowIndex: 3, columnIndex: 1 });
  });
});
