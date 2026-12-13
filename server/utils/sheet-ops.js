/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Operations on the Yjs document of a sheet (see sheet-data.js for the layout). Mirrors the
// mutations of the client (client/src/utils/sheet-doc.js): same ids, same Y.Map / plain values.

const crypto = require('crypto');
const Y = require('yjs');

const {
  ColumnTypes,
  isValidValue,
  DEFAULT_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
  MAX_COLUMNS,
  MAX_ROWS,
  MAX_MERGES,
  isMergeValue,
} = require('./sheet-data');

const COLUMN_TYPES = Object.values(ColumnTypes);

const OPTION_COLORS = [
  '#e8590c',
  '#3b5bdb',
  '#2f9e44',
  '#ae3ec9',
  '#0c8599',
  '#c2255c',
  '#e67700',
  '#5f3dc4',
];

const MAX_BIGINT = BigInt('9223372036854775807');
const MAX_OPERATIONS = 500;
const MAX_OPTIONS = 500;

class OperationError extends Error {
  constructor(index, message) {
    super(message);
    this.index = index;
  }
}

// Same format as the client's createId
const createId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isNil = (value) => value === null || value === undefined;
const isEmptyValue = (value) => value === null || value === undefined || value === '';

const clampWidth = (width) =>
  Math.round(Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, width)));

const readColumn = (doc, columnId) => {
  const def = doc.getMap('columnDefs').get(columnId);

  if (!def) {
    return null;
  }

  return {
    id: columnId,
    name: def.get('name') || '',
    type: def.get('type'),
    options: Array.isArray(def.get('options')) ? def.get('options') : [],
  };
};

// Applies the operations (already shaped as an array) to `doc`, in order. `userIds` is the set of
// the ids of existing users (person values). Throws OperationError(index, message) at the first
// invalid operation. Returns the results `[{ index, rowId?, columnId?, mergeId? }]` of the
// operations that create something.
const applyOperations = (doc, operations, { userIds = new Set() } = {}) => {
  const results = [];

  const columns = doc.getArray('columns');
  const columnDefs = doc.getMap('columnDefs');
  const rows = doc.getArray('rows');
  const cells = doc.getMap('cells');
  const hiddenRows = doc.getMap('hiddenRows');
  const merges = doc.getMap('merges');

  // The block `{ top, bottom, left, right }` (indexes) of a merge, null when a corner is gone
  const getMergeBounds = (value) => {
    if (!isMergeValue(value)) {
      return null;
    }

    const rowIds = rows.toArray();
    const columnIds = columns.toArray();

    const rowIndexes = [rowIds.indexOf(value.rowId), rowIds.indexOf(value.endRowId)];
    const columnIndexes = [columnIds.indexOf(value.columnId), columnIds.indexOf(value.endColumnId)];

    if (rowIndexes.includes(-1) || columnIndexes.includes(-1)) {
      return null;
    }

    return {
      top: Math.min(...rowIndexes),
      bottom: Math.max(...rowIndexes),
      left: Math.min(...columnIndexes),
      right: Math.max(...columnIndexes),
    };
  };

  const isOverlapping = (a, b) =>
    a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right;

  // Removes the merges whose corner row or column is gone
  const deleteBrokenMerges = () => {
    [...merges.keys()].forEach((mergeId) => {
      if (!getMergeBounds(merges.get(mergeId))) {
        merges.delete(mergeId);
      }
    });
  };

  const findColumnByName = (name) =>
    columns
      .toArray()
      .map((id) => readColumn(doc, id))
      .find((column) => column && column.name === name);

  const getColumnOrThrow = (index, columnId) => {
    const column = typeof columnId === 'string' ? readColumn(doc, columnId) : null;

    if (!column) {
      throw new OperationError(index, `Column not found: ${columnId}`);
    }

    return column;
  };

  const requireRow = (index, rowId) => {
    if (typeof rowId !== 'string' || !rows.toArray().includes(rowId)) {
      throw new OperationError(index, `Row not found: ${rowId}`);
    }
  };

  // The stored value of `value` for a cell of `column`
  const resolveValue = (index, column, value, label) => {
    if (isEmptyValue(value)) {
      return null;
    }

    let resolved = value;

    if (column.type === ColumnTypes.SELECT && typeof value === 'string') {
      const lower = value.toLowerCase();

      const option =
        column.options.find((item) => item.id === value) ||
        column.options.find(
          (item) => typeof item.name === 'string' && item.name.toLowerCase() === lower,
        );

      if (!option) {
        throw new OperationError(index, `${label}: unknown option "${value}"`);
      }

      resolved = option.id;
    }

    if (!isValidValue(column.type, resolved)) {
      throw new OperationError(index, `${label}: not a valid ${column.type} value`);
    }

    if (column.type === ColumnTypes.PERSON && !userIds.has(resolved)) {
      throw new OperationError(index, `${label}: user not found`);
    }

    return resolved;
  };

  // Position (index in the array of ids) of "after `afterId`" (null: the top, undefined: the end)
  const getInsertIndex = (index, ids, afterId, undefinedAtEnd, kind) => {
    if (afterId === undefined && undefinedAtEnd) {
      return ids.length;
    }

    if (afterId === null || afterId === undefined) {
      return 0;
    }

    const position = typeof afterId === 'string' ? ids.indexOf(afterId) : -1;

    if (position === -1) {
      throw new OperationError(index, `${kind} not found: ${afterId}`);
    }

    return position + 1;
  };

  const buildOptions = (index, options, previous = []) => {
    if (!Array.isArray(options) || options.length > MAX_OPTIONS) {
      throw new OperationError(index, `options must be an array of at most ${MAX_OPTIONS} items`);
    }

    const usedIds = new Set();

    return options.map((option, i) => {
      if (
        !isPlainObject(option) ||
        typeof option.name !== 'string' ||
        option.name === '' ||
        option.name.length > 1024 ||
        (!isNil(option.color) && (typeof option.color !== 'string' || option.color.length > 64)) ||
        (!isNil(option.id) && (typeof option.id !== 'string' || option.id.length > 128))
      ) {
        throw new OperationError(index, `options[${i}] must be { name, color? }`);
      }

      // An existing option is kept (same id) when given by id, or by name
      const existing = option.id
        ? previous.find((item) => item.id === option.id)
        : previous.find(
            (item) =>
              !usedIds.has(item.id) && item.name.toLowerCase() === option.name.toLowerCase(),
          );

      const id = existing ? existing.id : option.id || createId();

      if (usedIds.has(id)) {
        throw new OperationError(index, `options[${i}] is a duplicate`);
      }

      usedIds.add(id);

      return {
        id,
        name: option.name,
        color:
          option.color || (existing && existing.color) || OPTION_COLORS[i % OPTION_COLORS.length],
      };
    });
  };

  const buildColumnDef = (column) => {
    const def = new Y.Map();

    def.set('name', column.name);
    def.set('type', column.type);
    def.set('width', column.width);
    def.set('options', column.options);

    return def;
  };

  const checkWidth = (index, width) => {
    if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) {
      throw new OperationError(index, 'width must be a positive number');
    }
  };

  const checkName = (index, name) => {
    if (typeof name !== 'string' || name.length > 1024) {
      throw new OperationError(index, 'name must be a string of at most 1024 characters');
    }
  };

  const handlers = {
    setCell(index, op) {
      requireRow(index, op.rowId);
      const column = getColumnOrThrow(index, op.columnId);
      const value = resolveValue(index, column, op.value, 'value');

      let rowCells = cells.get(op.rowId);

      if (!rowCells) {
        rowCells = new Y.Map();
        cells.set(op.rowId, rowCells);
      }

      if (value === null) {
        rowCells.delete(column.id);
      } else if (rowCells.get(column.id) !== value) {
        rowCells.set(column.id, value);
      }
    },

    addRow(index, op) {
      if (!isNil(op.cells) && !isPlainObject(op.cells)) {
        throw new OperationError(index, 'cells must be an object');
      }

      if (!isNil(op.hidden) && typeof op.hidden !== 'boolean') {
        throw new OperationError(index, 'hidden must be a boolean');
      }

      if (rows.length >= MAX_ROWS) {
        throw new OperationError(index, `a sheet can have at most ${MAX_ROWS} rows`);
      }

      if (!isNil(op.afterRowId) && typeof op.afterRowId !== 'string') {
        throw new OperationError(index, 'afterRowId must be a string or null');
      }

      const rowCells = new Y.Map();

      Object.entries(op.cells || {}).forEach(([key, value]) => {
        const column = readColumn(doc, key) || findColumnByName(key);

        if (!column) {
          throw new OperationError(index, `Column not found: ${key}`);
        }

        const resolved = resolveValue(index, column, value, `cells.${key}`);

        if (resolved !== null) {
          rowCells.set(column.id, resolved);
        }
      });

      const at = getInsertIndex(index, rows.toArray(), op.afterRowId, true, 'Row');
      const id = createId();

      cells.set(id, rowCells);
      rows.insert(at, [id]);

      if (op.hidden) {
        hiddenRows.set(id, true);
      }

      results.push({ index, rowId: id });
    },

    deleteRow(index, op) {
      requireRow(index, op.rowId);

      rows.delete(rows.toArray().indexOf(op.rowId), 1);
      cells.delete(op.rowId);
      hiddenRows.delete(op.rowId);
      deleteBrokenMerges();
    },

    setRowHidden(index, op) {
      requireRow(index, op.rowId);

      if (typeof op.hidden !== 'boolean') {
        throw new OperationError(index, 'hidden must be a boolean');
      }

      if (op.hidden) {
        hiddenRows.set(op.rowId, true);
      } else if (hiddenRows.has(op.rowId)) {
        hiddenRows.delete(op.rowId);
      }
    },

    // Merges the block between two corner cells (any two opposite corners). Merges it overlaps are
    // removed. Only the value of the top-left cell is kept, as in Google Sheets.
    mergeCells(index, op) {
      requireRow(index, op.rowId);
      requireRow(index, op.endRowId);
      getColumnOrThrow(index, op.columnId);
      getColumnOrThrow(index, op.endColumnId);

      const bounds = getMergeBounds(op);

      if (bounds.top === bounds.bottom && bounds.left === bounds.right) {
        throw new OperationError(index, 'A merge must span at least two cells');
      }

      [...merges.keys()].forEach((mergeId) => {
        const other = getMergeBounds(merges.get(mergeId));

        if (!other || isOverlapping(bounds, other)) {
          merges.delete(mergeId);
        }
      });

      if (merges.size >= MAX_MERGES) {
        throw new OperationError(index, `a sheet can have at most ${MAX_MERGES} merges`);
      }

      const rowIds = rows.toArray().slice(bounds.top, bounds.bottom + 1);
      const columnIds = columns.toArray().slice(bounds.left, bounds.right + 1);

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

      const id = createId();

      merges.set(id, {
        rowId: rowIds[0],
        columnId: columnIds[0],
        endRowId: rowIds[rowIds.length - 1],
        endColumnId: columnIds[columnIds.length - 1],
      });

      results.push({ index, mergeId: id });
    },

    // Removes the merge that holds the cell
    unmergeCells(index, op) {
      requireRow(index, op.rowId);
      const column = getColumnOrThrow(index, op.columnId);

      const rowIndex = rows.toArray().indexOf(op.rowId);
      const columnIndex = columns.toArray().indexOf(column.id);
      const cell = { top: rowIndex, bottom: rowIndex, left: columnIndex, right: columnIndex };

      const mergeIds = [...merges.keys()].filter((mergeId) => {
        const bounds = getMergeBounds(merges.get(mergeId));
        return !!bounds && isOverlapping(bounds, cell);
      });

      if (mergeIds.length === 0) {
        throw new OperationError(index, 'The cell is not merged');
      }

      mergeIds.forEach((mergeId) => merges.delete(mergeId));
    },

    moveRow(index, op) {
      requireRow(index, op.rowId);

      if (op.afterRowId === undefined) {
        throw new OperationError(index, 'afterRowId is required (null for the top)');
      }

      if (op.afterRowId === op.rowId) {
        throw new OperationError(index, 'A row cannot be moved after itself');
      }

      const ids = rows.toArray();
      const fromIndex = ids.indexOf(op.rowId);

      ids.splice(fromIndex, 1);

      const at = getInsertIndex(index, ids, op.afterRowId, false, 'Row');

      if (at !== fromIndex) {
        rows.delete(fromIndex, 1);
        rows.insert(at, [op.rowId]);
      }
    },

    addColumn(index, op) {
      checkName(index, op.name);

      if (!COLUMN_TYPES.includes(op.type)) {
        throw new OperationError(index, `type must be one of ${COLUMN_TYPES.join(', ')}`);
      }

      if (columns.length >= MAX_COLUMNS) {
        throw new OperationError(index, `a sheet can have at most ${MAX_COLUMNS} columns`);
      }

      if (!isNil(op.width)) {
        checkWidth(index, op.width);
      }

      if (!isNil(op.afterColumnId) && typeof op.afterColumnId !== 'string') {
        throw new OperationError(index, 'afterColumnId must be a string or null');
      }

      if (!isNil(op.options) && op.type !== ColumnTypes.SELECT) {
        throw new OperationError(index, 'options are only for select columns');
      }

      const options = isNil(op.options) ? [] : buildOptions(index, op.options);
      const at = getInsertIndex(index, columns.toArray(), op.afterColumnId, true, 'Column');
      const id = createId();

      columnDefs.set(
        id,
        buildColumnDef({
          name: op.name,
          type: op.type,
          width: isNil(op.width) ? DEFAULT_COLUMN_WIDTH : clampWidth(op.width),
          options,
        }),
      );

      columns.insert(at, [id]);

      results.push({ index, columnId: id });
    },

    updateColumn(index, op) {
      const column = getColumnOrThrow(index, op.columnId);
      const def = columnDefs.get(column.id);

      if (op.type !== undefined && op.type !== column.type) {
        throw new OperationError(index, 'The type of a column cannot be changed');
      }

      if (!isNil(op.name)) {
        checkName(index, op.name);
        def.set('name', op.name);
      }

      if (!isNil(op.width)) {
        checkWidth(index, op.width);
        def.set('width', clampWidth(op.width));
      }

      if (!isNil(op.options)) {
        if (column.type !== ColumnTypes.SELECT) {
          throw new OperationError(index, 'options are only for select columns');
        }

        const options = buildOptions(index, op.options, column.options);
        const ids = new Set(options.map((option) => option.id));

        def.set('options', options);

        // Cells that point to a removed option are cleared
        cells.forEach((rowCells) => {
          const value = rowCells && rowCells.get(column.id);

          if (!isNil(value) && !ids.has(value)) {
            rowCells.delete(column.id);
          }
        });
      }
    },

    deleteColumn(index, op) {
      const column = getColumnOrThrow(index, op.columnId);

      columns.delete(columns.toArray().indexOf(column.id), 1);
      columnDefs.delete(column.id);
      deleteBrokenMerges();

      cells.forEach((rowCells) => {
        if (rowCells && typeof rowCells.delete === 'function') {
          rowCells.delete(column.id);
        }
      });
    },

    moveColumn(index, op) {
      const column = getColumnOrThrow(index, op.columnId);

      if (op.afterColumnId === undefined) {
        throw new OperationError(index, 'afterColumnId is required (null for the first position)');
      }

      if (op.afterColumnId === column.id) {
        throw new OperationError(index, 'A column cannot be moved after itself');
      }

      const ids = columns.toArray();
      const fromIndex = ids.indexOf(column.id);

      ids.splice(fromIndex, 1);

      const at = getInsertIndex(index, ids, op.afterColumnId, false, 'Column');

      if (at !== fromIndex) {
        columns.delete(fromIndex, 1);
        columns.insert(at, [column.id]);
      }
    },
  };

  doc.transact(() => {
    operations.forEach((op, index) => {
      if (!isPlainObject(op) || typeof op.op !== 'string' || !handlers[op.op]) {
        throw new OperationError(index, `op must be one of ${Object.keys(handlers).join(', ')}`);
      }

      handlers[op.op](index, op);
    });
  });

  return results;
};

// The candidate user ids of the string values of the operations (to look them up beforehand)
const collectStrings = (operations) => {
  const strings = new Set();

  const add = (value) => {
    // User ids are bigints: other strings cannot be ids (and would fail the lookup)
    if (typeof value === 'string' && /^\d{1,19}$/.test(value) && BigInt(value) <= MAX_BIGINT) {
      strings.add(value);
    }
  };

  operations.forEach((op) => {
    if (isPlainObject(op)) {
      add(op.value);

      if (isPlainObject(op.cells)) {
        Object.values(op.cells).forEach(add);
      }
    }
  });

  return [...strings];
};

module.exports = {
  MAX_OPERATIONS,
  OperationError,
  applyOperations,
  collectStrings,
};
