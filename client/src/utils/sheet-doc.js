/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Helpers over the Y.Doc of a sheet (layout shared with the server's snapshot validator):
//   doc.getArray('columns')   column ids
//   doc.getMap('columnDefs')  column id -> Y.Map { name, type, width, options }
//   doc.getArray('rows')      row ids
//   doc.getMap('cells')       row id -> Y.Map of column id -> value
//   doc.getMap('hiddenRows')  row id -> true (hidden for everyone)
//   doc.getMap('merges')      merge id -> { rowId, columnId, endRowId, endColumnId } (corners of the
//                             merged block by id; ignored when a corner row or column is gone)
// Every local change runs inside `doc.transact(fn, LOCAL_ORIGIN)`, so the undo manager of a client
// only tracks (and undoes) its own changes.

import * as Y from 'yjs';

export const COLUMN_TYPES = ['text', 'number', 'date', 'checkbox', 'select', 'person'];

export const DEFAULT_COLUMN_WIDTH = 160;
export const MIN_COLUMN_WIDTH = 60;
export const MAX_COLUMN_WIDTH = 800;

export const OPTION_COLORS = [
  '#e8590c',
  '#3b5bdb',
  '#2f9e44',
  '#ae3ec9',
  '#0c8599',
  '#c2255c',
  '#e67700',
  '#5f3dc4',
];

export const LOCAL_ORIGIN = { sheetLocal: true };

export const createId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  }

  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
};

/* Value coercion */

const pad = (number) => String(number).padStart(2, '0');

const isValidIsoDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
};

const toIsoDate = (raw) => {
  const text = String(raw).trim();

  if (!text) {
    return null;
  }

  if (isValidIsoDate(text)) {
    return text;
  }

  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);

  if (match) {
    const iso = `${match[1]}-${pad(match[2])}-${pad(match[3])}`;
    return isValidIsoDate(iso) ? iso : null;
  }

  // US order, as in a spreadsheet pasted from Excel or Sheets
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);

  if (match) {
    const year = match[3].length === 2 ? `20${match[3]}` : match[3];
    const iso = `${year}-${pad(match[1])}-${pad(match[2])}`;

    return isValidIsoDate(iso) ? iso : null;
  }

  const parsed = new Date(text);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
};

const TRUE_WORDS = ['true', 'yes', 'y', '1', 'x', 'checked', '✓', '✔'];
const FALSE_WORDS = ['false', 'no', 'n', '0', 'unchecked'];

const isEmptyValue = (value) => value === null || value === undefined || value === '';

const findOption = (column, raw) => {
  const text = String(raw).trim().toLowerCase();

  return (column.options || []).find(
    (option) => option.id === raw || option.name.trim().toLowerCase() === text,
  );
};

const findUser = (users, raw) => {
  const text = String(raw).trim().toLowerCase();

  return (users || []).find(
    (user) =>
      user.id === raw ||
      (user.name || '').trim().toLowerCase() === text ||
      (user.username || '').toLowerCase() === text ||
      (user.email || '').toLowerCase() === text,
  );
};

// A typed cell value for `raw` (what was typed, pasted or imported), or null when it is empty or
// cannot be represented by the type of the column.
export const coerceValue = (column, raw, ctx = {}) => {
  if (isEmptyValue(raw)) {
    return null;
  }

  switch (column.type) {
    case 'number': {
      if (typeof raw === 'number') {
        return Number.isFinite(raw) ? raw : null;
      }

      if (typeof raw === 'boolean') {
        return null;
      }

      const text = String(raw).trim().replace(/[,\s]/g, '');

      if (!text) {
        return null;
      }

      const number = Number(text);
      return Number.isFinite(number) ? number : null;
    }
    case 'date':
      return toIsoDate(raw);
    case 'checkbox': {
      if (typeof raw === 'boolean') {
        return raw;
      }

      const text = String(raw).trim().toLowerCase();

      if (TRUE_WORDS.includes(text)) {
        return true;
      }

      return FALSE_WORDS.includes(text) ? false : null;
    }
    case 'select': {
      const option = findOption(column, raw);
      return option ? option.id : null;
    }
    case 'person': {
      const user = findUser(ctx.users, raw);
      return user ? user.id : null;
    }
    default: {
      if (typeof raw === 'string') {
        return raw === '' ? null : raw;
      }

      return String(raw);
    }
  }
};

// The text of a value (what the cell shows, what is exported, filtered, searched and copied)
export const displayValue = (column, value, ctx = {}) => {
  if (isEmptyValue(value)) {
    return '';
  }

  switch (column.type) {
    case 'checkbox':
      return value ? 'true' : 'false';
    case 'select': {
      const option = (column.options || []).find((item) => item.id === value);
      return option ? option.name : '';
    }
    case 'person': {
      const user = (ctx.users || []).find((item) => item.id === value);
      return user ? user.name : '';
    }
    default:
      return String(value);
  }
};

/* Reading */

const readColumnDef = (columnDefs, id) => {
  const def = columnDefs.get(id);

  const get = (key) => (def && typeof def.get === 'function' ? def.get(key) : undefined);

  return {
    id,
    name: get('name') || '',
    type: COLUMN_TYPES.includes(get('type')) ? get('type') : 'text',
    width: Number.isFinite(get('width')) ? get('width') : DEFAULT_COLUMN_WIDTH,
    options: Array.isArray(get('options')) ? get('options') : [],
  };
};

const readRowCells = (cells, rowId, columnIds) => {
  const rowCells = cells.get(rowId);
  const result = {};

  if (rowCells && typeof rowCells.get === 'function') {
    columnIds.forEach((columnId) => {
      const value = rowCells.get(columnId);

      if (!isEmptyValue(value)) {
        result[columnId] = value;
      }
    });
  }

  return result;
};

const MERGE_KEYS = ['rowId', 'columnId', 'endRowId', 'endColumnId'];

const isMergeValue = (value) =>
  !!value &&
  typeof value === 'object' &&
  MERGE_KEYS.every((key) => typeof value[key] === 'string' && value[key] !== '');

// The merges whose corners exist, in id order (same as the server)
const readMerges = (doc, rowIdSet, columnIdSet) => {
  const result = [];

  doc.getMap('merges').forEach((value, id) => {
    if (
      isMergeValue(value) &&
      rowIdSet.has(value.rowId) &&
      rowIdSet.has(value.endRowId) &&
      columnIdSet.has(value.columnId) &&
      columnIdSet.has(value.endColumnId)
    ) {
      result.push({
        id,
        rowId: value.rowId,
        columnId: value.columnId,
        endRowId: value.endRowId,
        endColumnId: value.endColumnId,
      });
    }
  });

  return result.sort((a, b) => (a.id < b.id ? -1 : Number(a.id > b.id)));
};

// The snapshot of the document: { columns: [{ id, name, type, width, options }], rows: [{ id,
// cells, hidden? }], merges? }. `hidden` is only there (true) for a hidden row, `merges` only when
// there are some, as on the server.
export const docToSnapshot = (doc) => {
  const columnIds = doc.getArray('columns').toArray();
  const columnDefs = doc.getMap('columnDefs');
  const cells = doc.getMap('cells');
  const hiddenRows = doc.getMap('hiddenRows');
  const rowIds = doc.getArray('rows').toArray();

  const snapshot = {
    columns: columnIds.map((id) => readColumnDef(columnDefs, id)),
    rows: rowIds.map((id) => {
      const row = {
        id,
        cells: readRowCells(cells, id, columnIds),
      };

      if (hiddenRows.get(id) === true) {
        row.hidden = true;
      }

      return row;
    }),
  };

  const merges = readMerges(doc, new Set(rowIds), new Set(columnIds));

  if (merges.length > 0) {
    snapshot.merges = merges;
  }

  return snapshot;
};

/* Building */

const buildColumnDef = (column) => {
  const def = new Y.Map();

  def.set('name', column.name);
  def.set('type', column.type);
  def.set('width', column.width);
  def.set('options', column.options || []);

  return def;
};

// Fills an empty document from a snapshot. Rows and columns without an id get one.
export const buildDocFromSnapshot = (doc, snapshot) => {
  doc.transact(() => {
    const columns = doc.getArray('columns');
    const columnDefs = doc.getMap('columnDefs');
    const rows = doc.getArray('rows');
    const cells = doc.getMap('cells');

    const nextColumns = (snapshot.columns || []).map((column) => ({
      id: column.id || createId(),
      name: column.name || '',
      type: COLUMN_TYPES.includes(column.type) ? column.type : 'text',
      width: Number.isFinite(column.width) ? column.width : DEFAULT_COLUMN_WIDTH,
      options: column.options || [],
    }));

    columns.push(nextColumns.map((column) => column.id));

    nextColumns.forEach((column) => {
      columnDefs.set(column.id, buildColumnDef(column));
    });

    const nextRows = (snapshot.rows || []).map((row) => ({
      id: row.id || createId(),
      cells: row.cells || {},
      hidden: !!row.hidden,
    }));

    rows.push(nextRows.map((row) => row.id));

    nextRows.forEach((row) => {
      const rowCells = new Y.Map();

      nextColumns.forEach((column) => {
        if (!isEmptyValue(row.cells[column.id])) {
          rowCells.set(column.id, row.cells[column.id]);
        }
      });

      cells.set(row.id, rowCells);

      if (row.hidden) {
        doc.getMap('hiddenRows').set(row.id, true);
      }
    });

    (snapshot.merges || []).forEach((merge) => {
      if (isMergeValue(merge)) {
        doc.getMap('merges').set(merge.id || createId(), {
          rowId: merge.rowId,
          columnId: merge.columnId,
          endRowId: merge.endRowId,
          endColumnId: merge.endColumnId,
        });
      }
    });
  }, 'init');
};

export const createBlankSnapshot = (rowCount = 10, columnNames = ['A', 'B', 'C']) => ({
  columns: columnNames.map((name) => ({
    id: createId(),
    name,
    type: 'text',
    width: DEFAULT_COLUMN_WIDTH,
    options: [],
  })),
  rows: Array.from({ length: rowCount }, () => ({
    id: createId(),
    cells: {},
  })),
});

/* Mutations (all local, tracked by the undo manager) */

const transact = (doc, fn) => {
  doc.transact(fn, LOCAL_ORIGIN);
};

const getRowCells = (doc, rowId) => {
  const cells = doc.getMap('cells');
  let rowCells = cells.get(rowId);

  if (!rowCells) {
    rowCells = new Y.Map();
    cells.set(rowId, rowCells);
  }

  return rowCells;
};

// The formula behind a cell, unless its result was typed over (the server keeps these)
export const getFormula = (doc, rowId, columnId, value) => {
  const entry = doc.getMap('formulas').get(`${rowId}:${columnId}`);

  return entry && entry.result === value ? entry.formula : null;
};

export const setCell = (doc, rowId, columnId, value) => {
  transact(doc, () => {
    const rowCells = getRowCells(doc, rowId);

    if (isEmptyValue(value)) {
      rowCells.delete(columnId);
    } else if (rowCells.get(columnId) !== value) {
      rowCells.set(columnId, value);
    }
  });
};

export const addRow = (doc, index, cellValues = {}) => {
  const id = createId();

  transact(doc, () => {
    const rows = doc.getArray('rows');
    const at = index === undefined || index === null ? rows.length : Math.min(index, rows.length);

    const rowCells = new Y.Map();

    Object.entries(cellValues).forEach(([columnId, value]) => {
      if (!isEmptyValue(value)) {
        rowCells.set(columnId, value);
      }
    });

    doc.getMap('cells').set(id, rowCells);
    rows.insert(at, [id]);
  });

  return id;
};

// Removes the merges that use the row or column as a corner
const deleteMergesOf = (doc, id) => {
  const merges = doc.getMap('merges');

  [...merges.keys()].forEach((mergeId) => {
    const value = merges.get(mergeId);

    if (!isMergeValue(value) || MERGE_KEYS.some((key) => value[key] === id)) {
      merges.delete(mergeId);
    }
  });
};

export const deleteRow = (doc, rowId) => {
  transact(doc, () => {
    const rows = doc.getArray('rows');
    const index = rows.toArray().indexOf(rowId);

    if (index !== -1) {
      rows.delete(index, 1);
    }

    doc.getMap('cells').delete(rowId);

    if (doc.getMap('hiddenRows').has(rowId)) {
      doc.getMap('hiddenRows').delete(rowId);
    }

    deleteMergesOf(doc, rowId);
  });
};

// Hides (or shows) rows for everyone
export const setRowsHidden = (doc, rowIds, hidden) => {
  transact(doc, () => {
    const hiddenRows = doc.getMap('hiddenRows');

    rowIds.forEach((rowId) => {
      if (hidden) {
        if (hiddenRows.get(rowId) !== true) {
          hiddenRows.set(rowId, true);
        }
      } else if (hiddenRows.has(rowId)) {
        hiddenRows.delete(rowId);
      }
    });
  });
};

// Moves the row to `toIndex` (its index once the row is out of the list)
export const moveRow = (doc, rowId, toIndex) => {
  transact(doc, () => {
    const rows = doc.getArray('rows');
    const ids = rows.toArray();
    const fromIndex = ids.indexOf(rowId);

    if (fromIndex === -1) {
      return;
    }

    ids.splice(fromIndex, 1);
    const at = Math.max(0, Math.min(toIndex, ids.length));

    if (at === fromIndex) {
      return;
    }

    rows.delete(fromIndex, 1);
    rows.insert(at, [rowId]);
  });
};

export const addColumn = (doc, index, column = {}) => {
  const id = createId();

  transact(doc, () => {
    const columns = doc.getArray('columns');
    const at =
      index === undefined || index === null ? columns.length : Math.min(index, columns.length);

    doc.getMap('columnDefs').set(
      id,
      buildColumnDef({
        name: column.name === undefined ? '' : column.name,
        type: column.type || 'text',
        width: column.width || DEFAULT_COLUMN_WIDTH,
        options: column.options || [],
      }),
    );

    columns.insert(at, [id]);
  });

  return id;
};

export const deleteColumn = (doc, columnId) => {
  transact(doc, () => {
    const columns = doc.getArray('columns');
    const index = columns.toArray().indexOf(columnId);

    if (index !== -1) {
      columns.delete(index, 1);
    }

    doc.getMap('columnDefs').delete(columnId);

    doc.getMap('cells').forEach((rowCells) => {
      if (rowCells && typeof rowCells.delete === 'function') {
        rowCells.delete(columnId);
      }
    });

    deleteMergesOf(doc, columnId);
  });
};

export const moveColumn = (doc, columnId, toIndex) => {
  transact(doc, () => {
    const columns = doc.getArray('columns');
    const ids = columns.toArray();
    const fromIndex = ids.indexOf(columnId);

    if (fromIndex === -1) {
      return;
    }

    ids.splice(fromIndex, 1);
    const at = Math.max(0, Math.min(toIndex, ids.length));

    if (at === fromIndex) {
      return;
    }

    columns.delete(fromIndex, 1);
    columns.insert(at, [columnId]);
  });
};

const updateColumnDef = (doc, columnId, fn) => {
  transact(doc, () => {
    const def = doc.getMap('columnDefs').get(columnId);

    if (def) {
      fn(def);
    }
  });
};

export const renameColumn = (doc, columnId, name) => {
  updateColumnDef(doc, columnId, (def) => def.set('name', name));
};

export const setColumnWidth = (doc, columnId, width) => {
  const next = Math.round(Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, width)));

  updateColumnDef(doc, columnId, (def) => def.set('width', next));
};

export const createOption = (name, index = 0) => ({
  id: createId(),
  name,
  color: OPTION_COLORS[index % OPTION_COLORS.length],
});

// Replaces the options of a select column. Cells that point to a removed option are cleared.
export const setColumnOptions = (doc, columnId, options) => {
  transact(doc, () => {
    const def = doc.getMap('columnDefs').get(columnId);

    if (!def) {
      return;
    }

    def.set('options', options);

    const ids = new Set(options.map((option) => option.id));

    doc.getMap('cells').forEach((rowCells) => {
      const value = rowCells && rowCells.get(columnId);

      if (value !== undefined && value !== null && !ids.has(value)) {
        rowCells.delete(columnId);
      }
    });
  });
};

// Changes the type of a column, converting the values: what cannot be represented is cleared.
// Converting from select/person goes through the displayed text.
export const setColumnType = (doc, columnId, type, ctx = {}) => {
  transact(doc, () => {
    const def = doc.getMap('columnDefs').get(columnId);

    if (!def || def.get('type') === type) {
      return;
    }

    const prev = readColumnDef(doc.getMap('columnDefs'), columnId);
    const cells = doc.getMap('cells');

    let options = [];

    if (type === 'select') {
      // Distinct existing values become the options
      const names = [];

      cells.forEach((rowCells) => {
        const text = displayValue(prev, rowCells && rowCells.get(columnId), ctx);

        if (text && !names.includes(text)) {
          names.push(text);
        }
      });

      options = names.slice(0, 50).map((name, index) => createOption(name, index));
    }

    def.set('type', type);
    def.set('options', options);

    const next = { ...prev, type, options };

    cells.forEach((rowCells) => {
      if (!rowCells) {
        return;
      }

      const value = rowCells.get(columnId);

      if (isEmptyValue(value)) {
        return;
      }

      const converted = coerceValue(next, displayValue(prev, value, ctx), ctx);

      if (isEmptyValue(converted)) {
        rowCells.delete(columnId);
      } else {
        rowCells.set(columnId, converted);
      }
    });
  });
};

// Writes a rectangular block of raw strings from (rowIndex, columnIndex), over the rows and
// columns currently in the document (given in display order by the caller). Rows missing at the
// end are added. Returns the number of cells written.
export const pasteRange = (doc, rowIds, columnIds, startRow, startColumn, table, ctx = {}) => {
  let written = 0;

  transact(doc, () => {
    const columnDefs = doc.getMap('columnDefs');
    const ids = [...rowIds];

    table.forEach((line, rowOffset) => {
      let rowId = ids[startRow + rowOffset];

      if (!rowId) {
        rowId = createId();
        ids.push(rowId);

        doc.getMap('cells').set(rowId, new Y.Map());
        doc.getArray('rows').push([rowId]);
      }

      line.forEach((raw, columnOffset) => {
        const columnId = columnIds[startColumn + columnOffset];

        if (!columnId) {
          return;
        }

        const value = coerceValue(readColumnDef(columnDefs, columnId), raw, ctx);
        const rowCells = getRowCells(doc, rowId);

        if (isEmptyValue(value)) {
          rowCells.delete(columnId);
        } else {
          rowCells.set(columnId, value);
        }

        written += 1;
      });
    });
  });

  return written;
};

// Clears the cells of a block (rowIds/columnIds are the block's own ids, in display order) in one
// transaction, so one undo reverts it. Does nothing without write access. Returns cells cleared.
export const clearRange = (doc, rowIds, columnIds, canWrite = true) => {
  if (!canWrite) {
    return 0;
  }

  let cleared = 0;

  transact(doc, () => {
    const cells = doc.getMap('cells');

    rowIds.forEach((rowId) => {
      const rowCells = cells.get(rowId);

      if (rowCells) {
        columnIds.forEach((columnId) => {
          if (rowCells.has(columnId)) {
            rowCells.delete(columnId);
            cleared += 1;
          }
        });
      }
    });
  });

  return cleared;
};

// Fills a block with one raw value (coerced per column) in one transaction. Does nothing without
// write access. Returns the number of cells in the block that were visited.
export const fillRange = (doc, rowIds, columnIds, raw, ctx = {}, canWrite = true) => {
  if (!canWrite) {
    return 0;
  }

  let written = 0;

  transact(doc, () => {
    const columnDefs = doc.getMap('columnDefs');

    columnIds.forEach((columnId) => {
      const value = coerceValue(readColumnDef(columnDefs, columnId), raw, ctx);

      rowIds.forEach((rowId) => {
        const rowCells = getRowCells(doc, rowId);

        if (isEmptyValue(value)) {
          rowCells.delete(columnId);
        } else if (rowCells.get(columnId) !== value) {
          rowCells.set(columnId, value);
        }

        written += 1;
      });
    });
  });

  return written;
};

// Merges a block (`rowIds`/`columnIds`: its rows and columns, in sheet order). Merges it overlaps
// (`overlappingIds`) are removed, and only the value of the top-left cell is kept, as in Google
// Sheets. Returns the id of the merge.
export const mergeCells = (doc, rowIds, columnIds, overlappingIds = []) => {
  const id = createId();

  transact(doc, () => {
    const merges = doc.getMap('merges');
    const cells = doc.getMap('cells');

    overlappingIds.forEach((mergeId) => merges.delete(mergeId));

    rowIds.forEach((rowId, rowOffset) => {
      const rowCells = cells.get(rowId);

      if (rowCells) {
        columnIds.forEach((columnId, columnOffset) => {
          if ((rowOffset > 0 || columnOffset > 0) && rowCells.has(columnId)) {
            rowCells.delete(columnId);
          }
        });
      }
    });

    merges.set(id, {
      rowId: rowIds[0],
      columnId: columnIds[0],
      endRowId: rowIds[rowIds.length - 1],
      endColumnId: columnIds[columnIds.length - 1],
    });
  });

  return id;
};

export const unmergeCells = (doc, mergeIds) => {
  transact(doc, () => {
    mergeIds.forEach((mergeId) => doc.getMap('merges').delete(mergeId));
  });
};

/* A per-user undo manager: tracks only the changes made by this client */
export const createUndoManager = (doc) =>
  new Y.UndoManager(
    [
      doc.getArray('columns'),
      doc.getMap('columnDefs'),
      doc.getArray('rows'),
      doc.getMap('cells'),
      doc.getMap('hiddenRows'),
      doc.getMap('merges'),
    ],
    {
      trackedOrigins: new Set([LOCAL_ORIGIN]),
      captureTimeout: 400,
    },
  );

/* View: sort, filter and search (local to each viewer; the document is never touched) */

export const FILTER_OPS = {
  text: ['contains', 'equals', 'empty', 'notEmpty'],
  number: ['equals', 'gt', 'lt', 'empty', 'notEmpty'],
  date: ['equals', 'gt', 'lt', 'empty', 'notEmpty'],
  checkbox: ['checked', 'unchecked'],
  select: ['equals', 'empty', 'notEmpty'],
  person: ['equals', 'empty', 'notEmpty'],
};

const compareValues = (column, a, b, ctx) => {
  switch (column.type) {
    case 'number':
      return a - b;
    case 'checkbox':
      return Number(!!a) - Number(!!b);
    case 'date':
      return a < b ? -1 : Number(a > b);
    default:
      return displayValue(column, a, ctx).localeCompare(displayValue(column, b, ctx), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
  }
};

export const rowMatchesFilter = (row, column, filter, ctx = {}) => {
  const value = row.cells[column.id];
  const empty = isEmptyValue(value) || (column.type === 'checkbox' && !value);

  switch (filter.op) {
    case 'empty':
      return empty;
    case 'notEmpty':
      return !empty;
    case 'checked':
      return value === true;
    case 'unchecked':
      return value !== true;
    case 'contains':
      return displayValue(column, value, ctx)
        .toLowerCase()
        .includes(String(filter.value || '').toLowerCase());
    case 'equals': {
      if (column.type === 'select' || column.type === 'person') {
        return value === filter.value;
      }

      if (column.type === 'number') {
        return value === coerceValue(column, filter.value, ctx);
      }

      return (
        displayValue(column, value, ctx).toLowerCase() === String(filter.value || '').toLowerCase()
      );
    }
    case 'gt':
    case 'lt': {
      const target = coerceValue(column, filter.value, ctx);

      if (isEmptyValue(value) || isEmptyValue(target)) {
        return false;
      }

      return filter.op === 'gt'
        ? compareValues(column, value, target, ctx) > 0
        : compareValues(column, value, target, ctx) < 0;
    }
    default:
      return true;
  }
};

// `view`: { sort: { columnId, direction: 'asc' | 'desc' } | null, filters: [{ columnId, op, value }], search }
// Returns the rows to show, in order.
export const applyView = (columns, rows, view = {}, ctx = {}) => {
  const columnById = Object.fromEntries(columns.map((column) => [column.id, column]));

  let result = rows;

  (view.filters || []).forEach((filter) => {
    const column = columnById[filter.columnId];

    if (column) {
      result = result.filter((row) => rowMatchesFilter(row, column, filter, ctx));
    }
  });

  const search = (view.search || '').trim().toLowerCase();

  if (search) {
    result = result.filter((row) =>
      columns.some((column) =>
        displayValue(column, row.cells[column.id], ctx).toLowerCase().includes(search),
      ),
    );
  }

  const sortColumn = view.sort && columnById[view.sort.columnId];

  if (sortColumn) {
    const factor = view.sort.direction === 'desc' ? -1 : 1;

    // Stable: empty values go last in both directions
    result = result
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const left = a.row.cells[sortColumn.id];
        const right = b.row.cells[sortColumn.id];

        if (isEmptyValue(left) && isEmptyValue(right)) {
          return a.index - b.index;
        }

        if (isEmptyValue(left)) {
          return 1;
        }

        if (isEmptyValue(right)) {
          return -1;
        }

        return factor * compareValues(sortColumn, left, right, ctx) || a.index - b.index;
      })
      .map(({ row }) => row);
  }

  return result;
};
