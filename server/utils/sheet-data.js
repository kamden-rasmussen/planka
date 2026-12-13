/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure helpers for the data of a sheet.
//
// The snapshot (`sheet.data`) is `{ columns: [{ id, name, type, width, options }], rows: [{ id,
// cells: { [columnId]: value } }] }`, serialized by clients from the Yjs document:
//
// - `columns`: `Y.Array` of column ids; `columnDefs`: `Y.Map` of id to `Y.Map { name, type, width,
//   options }`;
// - `rows`: `Y.Array` of row ids; `cells`: `Y.Map` of row id to `Y.Map` of column id to value;
// - `hiddenRows`: `Y.Map` of row id to `true` (a hidden row has `hidden: true` in the snapshot);
// - `merges`: `Y.Map` of merge id to `{ rowId, columnId, endRowId, endColumnId }` (the corners of
//   the merged block, top-left and bottom-right, by id). A merge whose corner row or column is gone
//   is ignored. In the snapshot: `merges: [{ id, rowId, columnId, endRowId, endColumnId }]`.

const Y = require('yjs');

const ColumnTypes = {
  TEXT: 'text',
  NUMBER: 'number',
  DATE: 'date',
  CHECKBOX: 'checkbox',
  SELECT: 'select',
  PERSON: 'person',
};

const COLUMN_TYPES = Object.values(ColumnTypes);

const MAX_COLUMNS = 200;
const MAX_ROWS = 20000;
const MAX_TEXT_LENGTH = 65536;
const MAX_MERGES = 5000;

const MERGE_KEYS = ['rowId', 'columnId', 'endRowId', 'endColumnId'];

const DATE_REGEXP = /^\d{4}-\d{2}-\d{2}$/;

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

const isValidDate = (value) => {
  if (typeof value !== 'string' || !DATE_REGEXP.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

// Whether `value` is valid for a cell of a column of the type. `null` means an empty cell.
const isValidValue = (type, value) => {
  if (value === null || value === undefined) {
    return true;
  }

  switch (type) {
    case ColumnTypes.TEXT:
      return typeof value === 'string' && value.length <= MAX_TEXT_LENGTH;
    case ColumnTypes.NUMBER:
      return typeof value === 'number' && Number.isFinite(value);
    case ColumnTypes.DATE:
      return isValidDate(value);
    case ColumnTypes.CHECKBOX:
      return typeof value === 'boolean';
    case ColumnTypes.SELECT:
    case ColumnTypes.PERSON:
      return typeof value === 'string' && value !== '' && value.length <= 128;
    default:
      return false;
  }
};

// Resolves to `null` when the snapshot is valid, else to a message describing the first problem.
const validateSnapshot = (data) => {
  if (!isPlainObject(data)) {
    return 'data must be an object';
  }

  const { columns, rows } = data;

  if (!Array.isArray(columns) || !Array.isArray(rows)) {
    return 'data must have `columns` and `rows` arrays';
  }

  if (columns.length > MAX_COLUMNS) {
    return `a sheet can have at most ${MAX_COLUMNS} columns`;
  }

  if (rows.length > MAX_ROWS) {
    return `a sheet can have at most ${MAX_ROWS} rows`;
  }

  const typeByColumnId = new Map();

  for (let i = 0; i < columns.length; i += 1) {
    const column = columns[i];

    if (!isPlainObject(column)) {
      return `columns[${i}] must be an object`;
    }

    if (typeof column.id !== 'string' || column.id === '' || column.id.length > 128) {
      return `columns[${i}].id must be a non-empty string`;
    }

    if (typeByColumnId.has(column.id)) {
      return `columns[${i}].id is a duplicate`;
    }

    if (typeof column.name !== 'string' || column.name.length > 1024) {
      return `columns[${i}].name must be a string`;
    }

    if (!COLUMN_TYPES.includes(column.type)) {
      return `columns[${i}].type must be one of ${COLUMN_TYPES.join(', ')}`;
    }

    if (
      column.width !== undefined &&
      column.width !== null &&
      !(typeof column.width === 'number' && Number.isFinite(column.width) && column.width > 0)
    ) {
      return `columns[${i}].width must be a positive number`;
    }

    if (column.options !== undefined && column.options !== null) {
      if (!Array.isArray(column.options)) {
        return `columns[${i}].options must be an array`;
      }

      const optionIds = new Set();

      for (let j = 0; j < column.options.length; j += 1) {
        const option = column.options[j];

        if (
          !isPlainObject(option) ||
          typeof option.id !== 'string' ||
          option.id === '' ||
          typeof option.name !== 'string' ||
          optionIds.has(option.id)
        ) {
          return `columns[${i}].options[${j}] must be { id, name, color } with a unique id`;
        }

        optionIds.add(option.id);
      }
    }

    typeByColumnId.set(column.id, column.type);
  }

  const rowIds = new Set();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];

    if (!isPlainObject(row)) {
      return `rows[${i}] must be an object`;
    }

    if (typeof row.id !== 'string' || row.id === '' || row.id.length > 128) {
      return `rows[${i}].id must be a non-empty string`;
    }

    if (rowIds.has(row.id)) {
      return `rows[${i}].id is a duplicate`;
    }

    rowIds.add(row.id);

    if (row.hidden !== undefined && typeof row.hidden !== 'boolean') {
      return `rows[${i}].hidden must be a boolean`;
    }

    if (!isPlainObject(row.cells)) {
      return `rows[${i}].cells must be an object`;
    }

    const cellEntries = Object.entries(row.cells);

    for (let j = 0; j < cellEntries.length; j += 1) {
      const [columnId, value] = cellEntries[j];

      // Values of columns that are gone are ignored
      if (typeByColumnId.has(columnId) && !isValidValue(typeByColumnId.get(columnId), value)) {
        return `rows[${i}].cells.${columnId} is not a valid ${typeByColumnId.get(columnId)} value`;
      }
    }
  }

  const { merges } = data;

  if (merges !== undefined && merges !== null) {
    if (!Array.isArray(merges)) {
      return '`merges` must be an array';
    }

    if (merges.length > MAX_MERGES) {
      return `a sheet can have at most ${MAX_MERGES} merges`;
    }

    const mergeIds = new Set();

    for (let i = 0; i < merges.length; i += 1) {
      const merge = merges[i];

      if (
        !isPlainObject(merge) ||
        typeof merge.id !== 'string' ||
        merge.id === '' ||
        merge.id.length > 128 ||
        mergeIds.has(merge.id)
      ) {
        return `merges[${i}] must be an object with a unique id`;
      }

      mergeIds.add(merge.id);

      if (
        !rowIds.has(merge.rowId) ||
        !rowIds.has(merge.endRowId) ||
        !typeByColumnId.has(merge.columnId) ||
        !typeByColumnId.has(merge.endColumnId)
      ) {
        return `merges[${i}] must reference existing rows and columns`;
      }
    }
  }

  return null;
};

// Whether a stored merge value is well formed (its ids are not checked)
const isMergeValue = (value) =>
  isPlainObject(value) &&
  MERGE_KEYS.every((key) => typeof value[key] === 'string' && value[key] !== '');

// The merges of a Yjs document whose corners exist, in id order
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
        ..._.pick(value, MERGE_KEYS),
      });
    }
  });

  return _.sortBy(result, 'id');
};

// Builds a Yjs document (see the layout above) from a snapshot. With `includeRows` false only the
// columns are taken. Returns the encoded state (Uint8Array).
const buildState = (data, { includeRows = true } = {}) => {
  const doc = new Y.Doc({ gc: false });

  const columns = (data && data.columns) || [];
  const rows = (includeRows && data && data.rows) || [];

  doc.transact(() => {
    const columnIds = doc.getArray('columns');
    const columnDefs = doc.getMap('columnDefs');
    const rowIds = doc.getArray('rows');
    const cells = doc.getMap('cells');

    columns.forEach((column) => {
      columnIds.push([column.id]);

      const def = new Y.Map();
      def.set('name', column.name);
      def.set('type', column.type);
      def.set('width', _.isNil(column.width) ? null : column.width);
      def.set('options', _.isNil(column.options) ? [] : column.options);
      columnDefs.set(column.id, def);
    });

    rows.forEach((row) => {
      rowIds.push([row.id]);

      const rowCells = new Y.Map();

      Object.entries(row.cells).forEach(([columnId, value]) => {
        if (!_.isNil(value)) {
          rowCells.set(columnId, value);
        }
      });

      cells.set(row.id, rowCells);

      if (row.hidden) {
        doc.getMap('hiddenRows').set(row.id, true);
      }
    });

    if (includeRows && data && Array.isArray(data.merges)) {
      data.merges.forEach((merge) => {
        doc.getMap('merges').set(merge.id, _.pick(merge, MERGE_KEYS));
      });
    }
  });

  return Y.encodeStateAsUpdate(doc);
};

const DEFAULT_COLUMN_WIDTH = 160;
const MIN_COLUMN_WIDTH = 60;
const MAX_COLUMN_WIDTH = 800;

const isEmptyValue = (value) => value === null || value === undefined || value === '';

// The snapshot `{ columns, rows }` of a Yjs document (same as the client's `docToSnapshot`)
const docToSnapshot = (doc) => {
  const columnIds = doc.getArray('columns').toArray();
  const columnDefs = doc.getMap('columnDefs');
  const cells = doc.getMap('cells');
  const hiddenRows = doc.getMap('hiddenRows');
  const rowIds = doc.getArray('rows').toArray();

  const snapshot = {
    columns: columnIds.map((id) => {
      const def = columnDefs.get(id);
      const get = (key) => (def && typeof def.get === 'function' ? def.get(key) : undefined);

      return {
        id,
        name: get('name') || '',
        type: COLUMN_TYPES.includes(get('type')) ? get('type') : 'text',
        width: Number.isFinite(get('width')) ? get('width') : DEFAULT_COLUMN_WIDTH,
        options: Array.isArray(get('options')) ? get('options') : [],
      };
    }),
    rows: rowIds.map((id) => {
      const rowCells = cells.get(id);
      const result = {};

      if (rowCells && typeof rowCells.get === 'function') {
        columnIds.forEach((columnId) => {
          const value = rowCells.get(columnId);

          if (!isEmptyValue(value)) {
            result[columnId] = value;
          }
        });
      }

      return hiddenRows.get(id) === true
        ? { id, cells: result, hidden: true }
        : { id, cells: result };
    }),
  };

  const merges = readMerges(doc, new Set(rowIds), new Set(columnIds));

  if (merges.length > 0) {
    snapshot.merges = merges;
  }

  return snapshot;
};

// Whether an encoded Yjs document has any column or row (an empty document has neither)
const hasStateContent = (state) => {
  const doc = new Y.Doc({ gc: false });

  Y.applyUpdate(doc, new Uint8Array(state));

  return doc.getArray('columns').length > 0 || doc.getArray('rows').length > 0;
};

// The snapshot without the rows (the columns of a template).
const withoutRows = (data) => ({
  columns: (data && data.columns) || [],
  rows: [],
});

const escapeCsvField = (value) => {
  const string = String(value);

  return /[",\r\n]/.test(string) ? `"${string.replace(/"/g, '""')}"` : string;
};

// CSV (RFC 4180, CRLF) of the snapshot: the column names first, then a line per row. Select values
// are the option names, person values the user names (`userNameById`).
const buildCsv = (data, userNameById = {}) => {
  const columns = (data && data.columns) || [];
  const rows = (data && data.rows) || [];

  const optionNameByColumnId = {};

  columns.forEach((column) => {
    if (column.type === ColumnTypes.SELECT) {
      optionNameByColumnId[column.id] = _.fromPairs(
        (column.options || []).map((option) => [option.id, option.name]),
      );
    }
  });

  const formatValue = (column, value) => {
    if (_.isNil(value)) {
      return '';
    }

    switch (column.type) {
      case ColumnTypes.SELECT:
        return optionNameByColumnId[column.id][value] || '';
      case ColumnTypes.PERSON:
        return userNameById[value] || '';
      case ColumnTypes.CHECKBOX:
        return value ? 'true' : 'false';
      default:
        return value;
    }
  };

  const lines = [
    columns.map((column) => escapeCsvField(column.name)).join(','),
    ...rows.map((row) =>
      columns.map((column) => escapeCsvField(formatValue(column, row.cells[column.id]))).join(','),
    ),
  ];

  return `${lines.join('\r\n')}\r\n`;
};

module.exports = {
  ColumnTypes,
  isValidValue,
  validateSnapshot,
  DEFAULT_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MAX_COLUMNS,
  MAX_ROWS,
  MAX_MERGES,
  MERGE_KEYS,
  isMergeValue,
  docToSnapshot,
  buildState,
  hasStateContent,
  withoutRows,
  buildCsv,
};
