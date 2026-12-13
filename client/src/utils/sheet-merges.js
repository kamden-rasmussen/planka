/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Merged cells, as laid out on screen. A merge (see sheet-doc.js) names its corners by id, so its
// block follows moved rows and columns. On screen it covers the visible rows of that block: hidden
// rows are skipped, and while a sort, filter or search is active, merges that span rows show
// unmerged (as in Google Sheets).

const isOverlapping = (a, b) =>
  a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right;

// The block `{ top, bottom, left, right }` (indexes in `rowIds` / `columnIds`) between two corners,
// or null when one is missing
export const getMergeBounds = (merge, rowIds, columnIds) => {
  const rows = [rowIds.indexOf(merge.rowId), rowIds.indexOf(merge.endRowId)];
  const columns = [columnIds.indexOf(merge.columnId), columnIds.indexOf(merge.endColumnId)];

  if (rows.includes(-1) || columns.includes(-1)) {
    return null;
  }

  return {
    top: Math.min(...rows),
    bottom: Math.max(...rows),
    left: Math.min(...columns),
    right: Math.max(...columns),
  };
};

// The ids of the merges that overlap a block (indexes in `rowIds` / `columnIds`)
export const getOverlappingMergeIds = (merges, rowIds, columnIds, bounds) =>
  (merges || [])
    .filter((merge) => {
      const other = getMergeBounds(merge, rowIds, columnIds);
      return !!other && isOverlapping(bounds, other);
    })
    .map((merge) => merge.id);

// The merged blocks on screen: `blocks` ([{ mergeId, top, bottom, left, right }], indexes in
// `visibleRowIds` / `columnIds`) and `blockAt(rowIndex, columnIndex)` (the block that holds a cell,
// or null). `rowIds` is the order of the sheet. A merge that overlaps an earlier one is ignored.
export const getMergeLayout = ({ merges, rowIds, visibleRowIds, columnIds, isViewActive }) => {
  const blocks = [];
  const byCell = new Map();

  if (!merges || merges.length === 0) {
    return { blocks, blockAt: () => null };
  }

  const visibleIndexById = new Map(visibleRowIds.map((id, index) => [id, index]));

  merges.forEach((merge) => {
    const bounds = getMergeBounds(merge, rowIds, columnIds);

    if (!bounds || (isViewActive && bounds.top !== bounds.bottom)) {
      return;
    }

    const indexes = rowIds
      .slice(bounds.top, bounds.bottom + 1)
      .map((id) => visibleIndexById.get(id))
      .filter((index) => index !== undefined);

    if (indexes.length === 0) {
      return;
    }

    const block = {
      mergeId: merge.id,
      top: Math.min(...indexes),
      bottom: Math.max(...indexes),
      left: bounds.left,
      right: bounds.right,
    };

    if (block.top === block.bottom && block.left === block.right) {
      return;
    }

    if (blocks.some((other) => isOverlapping(block, other))) {
      return;
    }

    blocks.push(block);

    for (let row = block.top; row <= block.bottom; row += 1) {
      for (let column = block.left; column <= block.right; column += 1) {
        byCell.set(`${row}:${column}`, block);
      }
    }
  });

  return {
    blocks,
    blockAt: (rowIndex, columnIndex) => byCell.get(`${rowIndex}:${columnIndex}`) || null,
  };
};

// Grows a range (indexes on screen) until it holds every merged block it touches
export const expandBounds = (bounds, blocks) => {
  if (!bounds || blocks.length === 0) {
    return bounds;
  }

  let result = bounds;
  let isGrown = true;

  while (isGrown) {
    isGrown = false;

    // eslint-disable-next-line no-loop-func
    blocks.forEach((block) => {
      if (
        isOverlapping(result, block) &&
        (block.top < result.top ||
          block.bottom > result.bottom ||
          block.left < result.left ||
          block.right > result.right)
      ) {
        result = {
          top: Math.min(result.top, block.top),
          bottom: Math.max(result.bottom, block.bottom),
          left: Math.min(result.left, block.left),
          right: Math.max(result.right, block.right),
        };

        isGrown = true;
      }
    });
  }

  return result;
};

// Where a move of the active cell by (deltaRow, deltaColumn) from (rowIndex, columnIndex) lands:
// leaving a merged block moves past its far edge, entering one lands on its top-left cell.
export const getMoveTarget = (layout, rowIndex, columnIndex, deltaRow, deltaColumn, size) => {
  const clamp = (value, max) => Math.max(0, Math.min(max - 1, value));
  const current = layout.blockAt(rowIndex, columnIndex);

  let nextRow = rowIndex;
  let nextColumn = columnIndex;

  if (deltaRow > 0) {
    nextRow = (current ? current.bottom : rowIndex) + deltaRow;
  } else if (deltaRow < 0) {
    nextRow = (current ? current.top : rowIndex) + deltaRow;
  }

  if (deltaColumn > 0) {
    nextColumn = (current ? current.right : columnIndex) + deltaColumn;
  } else if (deltaColumn < 0) {
    nextColumn = (current ? current.left : columnIndex) + deltaColumn;
  }

  nextRow = clamp(nextRow, size.rows);
  nextColumn = clamp(nextColumn, size.columns);

  const target = layout.blockAt(nextRow, nextColumn);

  // Stayed inside the block (at an edge of the sheet): stay on its top-left cell
  return target
    ? { rowIndex: target.top, columnIndex: target.left }
    : { rowIndex: nextRow, columnIndex: nextColumn };
};
