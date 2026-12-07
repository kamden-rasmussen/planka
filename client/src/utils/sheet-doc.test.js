import * as Y from 'yjs';

import {
  addColumn,
  addRow,
  applyView,
  buildDocFromSnapshot,
  coerceValue,
  createBlankSnapshot,
  createUndoManager,
  deleteColumn,
  deleteRow,
  displayValue,
  docToSnapshot,
  moveColumn,
  moveRow,
  pasteRange,
  renameColumn,
  setCell,
  setColumnOptions,
  setColumnType,
  setColumnWidth,
} from './sheet-doc';

const snapshot = () => ({
  columns: [
    { id: 'c1', name: 'Name', type: 'text', width: 200, options: [] },
    { id: 'c2', name: 'Qty', type: 'number', width: 100, options: [] },
    {
      id: 'c3',
      name: 'Status',
      type: 'select',
      width: 120,
      options: [
        { id: 'o1', name: 'Open', color: '#111' },
        { id: 'o2', name: 'Done', color: '#222' },
      ],
    },
  ],
  rows: [
    { id: 'r1', cells: { c1: 'Banana', c2: 3, c3: 'o1' } },
    { id: 'r2', cells: { c1: 'apple', c2: 10 } },
    { id: 'r3', cells: { c1: 'Cherry', c3: 'o2' } },
  ],
});

const makeDoc = () => {
  const doc = new Y.Doc();
  buildDocFromSnapshot(doc, snapshot());

  return doc;
};

describe('snapshot building', () => {
  test('round-trips a snapshot through the Y.Doc', () => {
    expect(docToSnapshot(makeDoc())).toEqual(snapshot());
  });

  test('builds a blank snapshot with ids', () => {
    const doc = new Y.Doc();
    buildDocFromSnapshot(doc, createBlankSnapshot(4, ['x', 'y']));

    const result = docToSnapshot(doc);

    expect(result.columns.map((column) => column.name)).toEqual(['x', 'y']);
    expect(result.rows).toHaveLength(4);
    expect(new Set(result.rows.map((row) => row.id)).size).toBe(4);
  });

  test('uses the layout shared with the server', () => {
    const doc = new Y.Doc();
    buildDocFromSnapshot(doc, {
      columns: [{ id: 'a', name: 'A', type: 'text', width: 100, options: [] }],
      rows: [{ id: 'r', cells: { a: '' } }],
    });

    expect(doc.getArray('columns').toArray()).toEqual(['a']);
    expect(doc.getMap('columnDefs').get('a').get('type')).toBe('text');
    expect(doc.getArray('rows').toArray()).toEqual(['r']);
    expect(doc.getMap('cells').get('r').has('a')).toBe(false);
  });
});

describe('typed value coercion', () => {
  const users = [{ id: 'u1', name: 'Ann Lee', email: 'ann@x.io' }];
  const select = { type: 'select', options: [{ id: 'o1', name: 'Open', color: '#000' }] };

  test('numbers', () => {
    expect(coerceValue({ type: 'number' }, '1,234.5')).toBe(1234.5);
    expect(coerceValue({ type: 'number' }, 'abc')).toBeNull();
    expect(coerceValue({ type: 'number' }, '')).toBeNull();
    expect(coerceValue({ type: 'number' }, 0)).toBe(0);
  });

  test('dates', () => {
    expect(coerceValue({ type: 'date' }, '2026-03-04')).toBe('2026-03-04');
    expect(coerceValue({ type: 'date' }, '3/4/2026')).toBe('2026-03-04');
    expect(coerceValue({ type: 'date' }, '2026-02-31')).toBeNull();
    expect(coerceValue({ type: 'date' }, 'nope')).toBeNull();
  });

  test('checkboxes', () => {
    expect(coerceValue({ type: 'checkbox' }, 'Yes')).toBe(true);
    expect(coerceValue({ type: 'checkbox' }, 'false')).toBe(false);
    expect(coerceValue({ type: 'checkbox' }, 'maybe')).toBeNull();
  });

  test('select and person by id or name', () => {
    expect(coerceValue(select, 'open')).toBe('o1');
    expect(coerceValue(select, 'Closed')).toBeNull();
    expect(coerceValue({ type: 'person' }, 'ann lee', { users })).toBe('u1');
    expect(coerceValue({ type: 'person' }, 'Bob', { users })).toBeNull();
  });

  test('display values', () => {
    expect(displayValue(select, 'o1')).toBe('Open');
    expect(displayValue({ type: 'person' }, 'u1', { users })).toBe('Ann Lee');
    expect(displayValue({ type: 'text' }, null)).toBe('');
  });
});

describe('mutations', () => {
  test('cells, rows and columns', () => {
    const doc = makeDoc();

    setCell(doc, 'r2', 'c1', 'Pear');
    setCell(doc, 'r1', 'c2', null);
    const rowId = addRow(doc, 1, { c1: 'New' });
    const columnId = addColumn(doc, 0, { name: 'First', type: 'date' });
    deleteRow(doc, 'r3');

    const result = docToSnapshot(doc);

    expect(result.rows.map((row) => row.id)).toEqual(['r1', rowId, 'r2']);
    expect(result.rows[0].cells).toEqual({ c1: 'Banana', c3: 'o1' });
    expect(result.rows[2].cells.c1).toBe('Pear');
    expect(result.columns[0]).toMatchObject({ id: columnId, name: 'First', type: 'date' });
  });

  test('delete column removes its cells', () => {
    const doc = makeDoc();
    deleteColumn(doc, 'c2');

    const result = docToSnapshot(doc);

    expect(result.columns.map((column) => column.id)).toEqual(['c1', 'c3']);
    expect(result.rows[0].cells).toEqual({ c1: 'Banana', c3: 'o1' });
  });

  test('move rows and columns', () => {
    const doc = makeDoc();

    moveRow(doc, 'r1', 2);
    moveColumn(doc, 'c3', 0);

    const result = docToSnapshot(doc);

    expect(result.rows.map((row) => row.id)).toEqual(['r2', 'r3', 'r1']);
    expect(result.columns.map((column) => column.id)).toEqual(['c3', 'c1', 'c2']);
  });

  test('rename and resize clamp', () => {
    const doc = makeDoc();
    renameColumn(doc, 'c1', 'Item');
    setColumnWidth(doc, 'c1', 5);
    setColumnWidth(doc, 'c2', 5000);

    const { columns } = docToSnapshot(doc);

    expect(columns[0]).toMatchObject({ name: 'Item', width: 60 });
    expect(columns[1].width).toBe(800);
  });

  test('removing a select option clears the cells that used it', () => {
    const doc = makeDoc();
    setColumnOptions(doc, 'c3', [{ id: 'o1', name: 'Open', color: '#111' }]);

    expect(docToSnapshot(doc).rows[2].cells).toEqual({ c1: 'Cherry' });
  });

  test('changing the type converts or clears values', () => {
    const doc = makeDoc();

    setColumnType(doc, 'c3', 'text');
    expect(docToSnapshot(doc).rows[0].cells.c3).toBe('Open');

    setColumnType(doc, 'c1', 'number');
    expect(docToSnapshot(doc).rows[0].cells.c1).toBeUndefined();

    setColumnType(doc, 'c2', 'select');
    const result = docToSnapshot(doc);

    expect(result.columns[1].options.map((option) => option.name).sort()).toEqual(['10', '3']);
    expect(displayValue(result.columns[1], result.rows[0].cells.c2)).toBe('3');
  });

  test('paste a range, adding the missing rows', () => {
    const doc = makeDoc();
    const written = pasteRange(doc, ['r1', 'r2', 'r3'], ['c1', 'c2', 'c3'], 2, 1, [
      ['5', 'Open'],
      ['x', 'Done'],
    ]);

    const { rows } = docToSnapshot(doc);

    expect(written).toBe(4);
    expect(rows).toHaveLength(4);
    expect(rows[2].cells).toEqual({ c1: 'Cherry', c2: 5, c3: 'o1' });
    expect(rows[3].cells).toEqual({ c3: 'o2' });
  });
});

describe('undo', () => {
  test('only undoes changes made by this client', () => {
    const doc = makeDoc();
    const remote = new Y.Doc();
    Y.applyUpdate(remote, Y.encodeStateAsUpdate(doc));

    const undoManager = createUndoManager(doc);

    setCell(doc, 'r1', 'c1', 'Mine');

    remote.getMap('cells').get('r2').set('c1', 'Theirs');
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(remote), 'remote');

    undoManager.undo();

    const { rows } = docToSnapshot(doc);

    expect(rows[0].cells.c1).toBe('Banana');
    expect(rows[1].cells.c1).toBe('Theirs');

    undoManager.redo();
    expect(docToSnapshot(doc).rows[0].cells.c1).toBe('Mine');
  });

  test('does not track the initial build', () => {
    const doc = new Y.Doc();
    const undoManager = createUndoManager(doc);
    buildDocFromSnapshot(doc, snapshot());

    expect(undoManager.undoStack).toHaveLength(0);
  });
});

describe('sort, filter and search', () => {
  const { columns, rows } = snapshot();
  const names = (list) => list.map((row) => row.cells.c1);
  const sorted = (columnId, direction) =>
    names(applyView(columns, rows, { sort: { columnId, direction } }));

  test('sorts, empty values last', () => {
    expect(sorted('c1', 'asc')).toEqual(['apple', 'Banana', 'Cherry']);
    expect(sorted('c2', 'desc')).toEqual(['apple', 'Banana', 'Cherry']);
    expect(sorted('c2', 'asc')).toEqual(['Banana', 'apple', 'Cherry']);
    expect(sorted('c3', 'asc')).toEqual(['Cherry', 'Banana', 'apple']);
  });

  test('filters', () => {
    const view = (filter) => names(applyView(columns, rows, { filters: [filter] }));

    expect(view({ columnId: 'c1', op: 'contains', value: 'AN' })).toEqual(['Banana']);
    expect(view({ columnId: 'c2', op: 'gt', value: '5' })).toEqual(['apple']);
    expect(view({ columnId: 'c2', op: 'empty' })).toEqual(['Cherry']);
    expect(view({ columnId: 'c3', op: 'equals', value: 'o2' })).toEqual(['Cherry']);
  });

  test('searches the displayed text and combines with sort', () => {
    expect(names(applyView(columns, rows, { search: 'open' }))).toEqual(['Banana']);
    expect(
      names(applyView(columns, rows, { search: 'n', sort: { columnId: 'c1', direction: 'asc' } })),
    ).toEqual(['Banana', 'Cherry']);
  });
});
