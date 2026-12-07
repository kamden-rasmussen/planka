/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { buildDelimited } from './sheet-csv';
import { displayValue } from './sheet-doc';

// A range is { anchor: { rowId, colId }, focus: { rowId, colId } }. Its rectangle is computed from
// the visible row order (after sort and filter) and the column order.

// { top, bottom, left, right } (indexes, inclusive), or null when an end is not visible
export const getRangeBounds = (range, rowIds, columnIds) => {
  if (!range) {
    return null;
  }

  const anchorRow = rowIds.indexOf(range.anchor.rowId);
  const focusRow = rowIds.indexOf(range.focus.rowId);
  const anchorColumn = columnIds.indexOf(range.anchor.colId);
  const focusColumn = columnIds.indexOf(range.focus.colId);

  if (anchorRow === -1 || focusRow === -1 || anchorColumn === -1 || focusColumn === -1) {
    return null;
  }

  return {
    top: Math.min(anchorRow, focusRow),
    bottom: Math.max(anchorRow, focusRow),
    left: Math.min(anchorColumn, focusColumn),
    right: Math.max(anchorColumn, focusColumn),
  };
};

export const getBoundsSize = (bounds) =>
  bounds ? (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1) : 0;

export const isInBounds = (bounds, rowIndex, columnIndex) =>
  !!bounds &&
  rowIndex >= bounds.top &&
  rowIndex <= bounds.bottom &&
  columnIndex >= bounds.left &&
  columnIndex <= bounds.right;

export const getBoundsRowIds = (bounds, rowIds) => rowIds.slice(bounds.top, bounds.bottom + 1);

export const getBoundsColumnIds = (bounds, columnIds) =>
  columnIds.slice(bounds.left, bounds.right + 1);

// The cell texts of a block, as displayed (checkbox is TRUE or FALSE)
export const rangeToTable = (columns, rows, bounds, ctx = {}) =>
  rows.slice(bounds.top, bounds.bottom + 1).map((row) =>
    columns.slice(bounds.left, bounds.right + 1).map((column) => {
      const text = displayValue(column, row.cells[column.id], ctx);

      return column.type === 'checkbox' ? text.toUpperCase() : text;
    }),
  );

export const buildRangeTsv = (columns, rows, bounds, ctx = {}) =>
  buildDelimited(rangeToTable(columns, rows, bounds, ctx), '\t');
