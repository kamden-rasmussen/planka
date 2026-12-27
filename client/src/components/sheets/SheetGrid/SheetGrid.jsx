/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../../../selectors';
import { parseTsv } from '../../../utils/sheet-csv';
import {
  buildRangeTsv,
  getBoundsColumnIds,
  getBoundsRowIds,
  getBoundsSize,
  getRangeBounds,
  isInBounds,
} from '../../../utils/sheet-range';
import {
  addColumn,
  addRow,
  applyView,
  clearRange,
  coerceValue,
  deleteColumn,
  deleteRow,
  docToSnapshot,
  fillRange,
  mergeCells,
  moveColumn,
  moveRow,
  pasteRange,
  renameColumn,
  setCell,
  setColumnOptions,
  setColumnType,
  setColumnWidth,
  setRowsHidden,
  unmergeCells,
  MIN_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
} from '../../../utils/sheet-doc';
import {
  expandBounds,
  getMergeLayout,
  getMoveTarget,
  getOverlappingMergeIds,
} from '../../../utils/sheet-merges';
import { CellEditor, CellValue } from './Cell';
import ColumnMenu from './ColumnMenu';
import ViewTools from './ViewTools';

import JumpToBottomButton from '../../common/JumpToBottomButton';

import styles from './SheetGrid.module.scss';

const MAX_COLUMNS = 200;
const MAX_ROWS = 20000;
const ROW_HEADER_WIDTH = 84;
const LONG_PRESS_MS = 400;
const LONG_PRESS_SLOP = 8;
const EDGE_ZONE = 40;
const MAX_SCROLL_SPEED = 24;
const ADD_COLUMN_WIDTH = 48;
const TYPE_ICONS = {
  text: 'Aa',
  number: '#',
  date: 'D',
  checkbox: '✓',
  select: '◉',
  person: '@',
};

const INITIAL_VIEW = { search: '', sort: null, filters: [] };

const getDropIndex = (ids, draggedId, targetId, isAfter) => {
  const rest = ids.filter((id) => id !== draggedId);

  return rest.indexOf(targetId) + (isAfter ? 1 : 0);
};

const isAfterMidpoint = (event, isHorizontal) => {
  const rect = event.currentTarget.getBoundingClientRect();

  return isHorizontal
    ? event.clientX > rect.left + rect.width / 2
    : event.clientY > rect.top + rect.height / 2;
};

const getInitials = (name) =>
  (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();

// The grid of a sheet, bound to its Y.Doc (see utils/sheet-doc.js for the layout)
const SheetGrid = React.memo(({ sheetId, doc, awareness, undoManager, canWrite, presenceNode }) => {
  const users = useSelector(selectors.selectKnownUsersForSheets);

  const [t, i18n] = useTranslation();

  const rootRef = useRef(null);
  const scrollerRef = useRef(null);

  const [version, setVersion] = useState(0);
  const [view, setView] = useState(INITIAL_VIEW);
  const [active, setActive] = useState(null);
  const [anchor, setAnchor] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [rowMenu, setRowMenu] = useState(null);
  const [resizing, setResizing] = useState(null);
  const [drop, setDrop] = useState(null);
  const [remoteStates, setRemoteStates] = useState([]);
  const [undoState, setUndoState] = useState({
    canUndo: false,
    canRedo: false,
  });

  const ctx = useMemo(() => ({ users }), [users]);

  useEffect(() => {
    const handleUpdate = () => setVersion((prev) => prev + 1);

    doc.on('update', handleUpdate);

    return () => {
      doc.off('update', handleUpdate);
    };
  }, [doc]);

  useEffect(() => {
    const handleStack = () =>
      setUndoState({
        canUndo: undoManager.undoStack.length > 0,
        canRedo: undoManager.redoStack.length > 0,
      });

    handleStack();

    undoManager.on('stack-item-added', handleStack);
    undoManager.on('stack-item-popped', handleStack);
    undoManager.on('stack-cleared', handleStack);

    return () => {
      undoManager.off('stack-item-added', handleStack);
      undoManager.off('stack-item-popped', handleStack);
      undoManager.off('stack-cleared', handleStack);
    };
  }, [undoManager]);

  useEffect(() => {
    const handleChange = () => {
      setRemoteStates(
        [...awareness.getStates().entries()]
          .filter(([clientId, state]) => clientId !== doc.clientID && state && state.user)
          .map(([clientId, state]) => ({
            clientId,
            user: state.user,
            cell: state.cell || null,
          })),
      );
    };

    handleChange();
    awareness.on('change', handleChange);

    return () => {
      awareness.off('change', handleChange);
    };
  }, [awareness, doc]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const snapshot = useMemo(() => docToSnapshot(doc), [doc, version]);
  const { columns, rows, merges } = snapshot;

  const isViewActive = !!view.search.trim() || !!view.sort || view.filters.length > 0;

  // Hidden rows (shared, in the document) are left out before the view is applied
  const shownRows = useMemo(() => rows.filter((row) => !row.hidden), [rows]);
  const hiddenCount = rows.length - shownRows.length;

  const visibleRows = useMemo(
    () => applyView(columns, shownRows, view, ctx),
    [columns, shownRows, view, ctx],
  );

  const columnIds = useMemo(() => columns.map((column) => column.id), [columns]);
  const rowIds = useMemo(() => rows.map((row) => row.id), [rows]);
  const visibleRowIds = useMemo(() => visibleRows.map((row) => row.id), [visibleRows]);

  // The rows hidden just above each shown row (and after the last one), for the unhide markers
  const hiddenRunsByRowId = useMemo(() => {
    const result = {};
    let run = [];

    rows.forEach((row) => {
      if (row.hidden) {
        run.push(row.id);
      } else {
        if (run.length > 0) {
          result[row.id] = { above: run };
        }

        run = [];
      }
    });

    if (run.length > 0 && shownRows.length > 0) {
      const lastId = shownRows[shownRows.length - 1].id;
      result[lastId] = { ...result[lastId], below: run };
    }

    return result;
  }, [rows, shownRows]);

  // Row numbers follow the sheet (a gap shows where rows are hidden), or the view while one is active
  const rowNumberById = useMemo(
    () => Object.fromEntries(rows.map((row, index) => [row.id, index + 1])),
    [rows],
  );

  const mergeLayout = useMemo(
    () =>
      getMergeLayout({
        merges,
        rowIds,
        visibleRowIds,
        columnIds,
        isViewActive,
      }),
    [merges, rowIds, visibleRowIds, columnIds, isViewActive],
  );

  const rowIndex = active ? visibleRowIds.indexOf(active.rowId) : -1;
  const columnIndex = active ? columnIds.indexOf(active.colId) : -1;
  const activeCell = rowIndex !== -1 && columnIndex !== -1 ? active : null;
  const activeBlock = activeCell ? mergeLayout.blockAt(rowIndex, columnIndex) : null;

  // The range runs from the anchor to the active cell (the focus), grown over the merged cells it
  // touches. It is ignored when an end is hidden by the view.
  const rangeBounds = useMemo(
    () =>
      anchor && activeCell
        ? expandBounds(
            getRangeBounds({ anchor, focus: activeCell }, visibleRowIds, columnIds),
            mergeLayout.blocks,
          )
        : null,
    [anchor, activeCell, visibleRowIds, columnIds, mergeLayout],
  );

  const isSameBounds = (a, b) =>
    !!a &&
    !!b &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.left === b.left &&
    a.right === b.right;

  // One merged cell is not a multi-cell range
  const isMulti =
    !!rangeBounds &&
    getBoundsSize(rangeBounds) > 1 &&
    !mergeLayout.blocks.some((block) => isSameBounds(block, rangeBounds));

  // What actions apply to: the range, or else the active cell (all of it when merged)
  const selBounds =
    rangeBounds ||
    activeBlock ||
    (activeCell
      ? {
          top: rowIndex,
          bottom: rowIndex,
          left: columnIndex,
          right: columnIndex,
        }
      : null);

  // A merge of the selected range: rows that span rows can't be merged while a view is active
  const canMerge = canWrite && isMulti && (!isViewActive || rangeBounds.top === rangeBounds.bottom);

  const selectedBlock = !isMulti ? activeBlock : null;

  const activeRef = useRef(null);
  activeRef.current = activeCell;

  const dragRef = useRef({
    isActive: false,
    anchor: null,
    x: 0,
    y: 0,
    raf: 0,
    last: null,
  });
  const longPressRef = useRef({ timer: null, x: 0, y: 0 });
  const suppressClickRef = useRef(false);
  const downWasActiveRef = useRef(null);
  const listenersRef = useRef(null);

  useEffect(() => {
    awareness.setLocalStateField(
      'cell',
      activeCell ? { rowId: activeCell.rowId, colId: activeCell.colId } : null,
    );
  }, [awareness, activeCell]);

  useEffect(
    () => () => {
      awareness.setLocalStateField('cell', null);
    },
    [awareness],
  );

  const remoteByCell = useMemo(() => {
    const result = {};

    remoteStates.forEach(({ user, cell }) => {
      if (cell && cell.rowId && cell.colId) {
        result[`${cell.rowId}:${cell.colId}`] = user;
      }
    });

    return result;
  }, [remoteStates]);

  const remoteUsers = useMemo(() => {
    const byId = new Map();

    remoteStates.forEach(({ user }) => {
      if (user.id && !byId.has(user.id)) {
        byId.set(user.id, user);
      }
    });

    return [...byId.values()];
  }, [remoteStates]);

  const focusGrid = useCallback(() => {
    if (scrollerRef.current) {
      scrollerRef.current.focus({ preventScroll: true });
    }
  }, []);

  const select = useCallback((rowId, colId) => {
    setAnchor(null);
    setActive({ rowId, colId });

    requestAnimationFrame(() => {
      const element =
        scrollerRef.current && scrollerRef.current.querySelector(`[data-cell="${rowId}:${colId}"]`);

      if (element && element.scrollIntoView) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }, []);

  const applyRange = useCallback((anchorCell, focusCell) => {
    const isSame = anchorCell.rowId === focusCell.rowId && anchorCell.colId === focusCell.colId;

    setAnchor(isSame ? null : anchorCell);
    setActive(focusCell);
  }, []);

  const extend = (deltaRow, deltaColumn) => {
    if (!activeCell) {
      return;
    }

    const nextRow = Math.max(0, Math.min(visibleRowIds.length - 1, rowIndex + deltaRow));
    const nextColumn = Math.max(0, Math.min(columnIds.length - 1, columnIndex + deltaColumn));
    const rowId = visibleRowIds[nextRow];
    const colId = columnIds[nextColumn];

    applyRange(anchor || activeCell, { rowId, colId });

    requestAnimationFrame(() => {
      const element =
        scrollerRef.current &&
        scrollerRef.current.querySelector(`[data-row-id="${rowId}"][data-col-id="${colId}"]`);

      if (element && element.scrollIntoView) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  };

  const selectAll = () => {
    if (visibleRowIds.length > 0 && columnIds.length > 0) {
      applyRange(
        { rowId: visibleRowIds[0], colId: columnIds[0] },
        {
          rowId: visibleRowIds[visibleRowIds.length - 1],
          colId: columnIds[columnIds.length - 1],
        },
      );
    }

    focusGrid();
  };

  const selectColumn = (colId, isShift) => {
    if (visibleRowIds.length > 0) {
      const from = anchor || activeCell;

      applyRange(
        {
          rowId: visibleRowIds[0],
          colId: isShift && from ? from.colId : colId,
        },
        { rowId: visibleRowIds[visibleRowIds.length - 1], colId },
      );
    }

    focusGrid();
  };

  const selectRow = (rowId, isShift) => {
    if (columnIds.length > 0) {
      const from = anchor || activeCell;

      applyRange(
        { rowId: isShift && from ? from.rowId : rowId, colId: columnIds[0] },
        { rowId, colId: columnIds[columnIds.length - 1] },
      );
    }

    focusGrid();
  };

  const move = useCallback(
    (deltaRow, deltaColumn) => {
      if (!activeCell) {
        if (visibleRowIds[0] && columnIds[0]) {
          select(visibleRowIds[0], columnIds[0]);
        }

        return;
      }

      const target = getMoveTarget(mergeLayout, rowIndex, columnIndex, deltaRow, deltaColumn, {
        rows: visibleRowIds.length,
        columns: columnIds.length,
      });

      select(visibleRowIds[target.rowIndex], columnIds[target.columnIndex]);
    },
    [activeCell, visibleRowIds, columnIds, rowIndex, columnIndex, select, mergeLayout],
  );

  const handleCommit = useCallback(
    (raw, moveTo) => {
      setEditing(null);

      if (activeCell) {
        const column = columns[columnIndex];
        const isEmptyRaw = raw === null || raw === undefined || String(raw).trim() === '';
        const value = isEmptyRaw ? null : coerceValue(column, raw, ctx);

        // Unusable text (e.g. letters in a number) leaves the cell as it was
        if (isEmptyRaw || value !== null) {
          setCell(doc, activeCell.rowId, activeCell.colId, value);
        }
      }

      if (moveTo === 'down') {
        const isLastRow =
          (activeBlock ? activeBlock.bottom : rowIndex) === visibleRowIds.length - 1;

        // Enter on the last row adds an empty row below and moves to it (not while a view hides rows)
        if (activeCell && isLastRow && !isViewActive && rows.length < MAX_ROWS) {
          const rowId = addRow(doc);

          select(rowId, activeCell.colId);
        } else {
          move(1, 0);
        }
      } else if (moveTo === 'up') {
        move(-1, 0);
      } else if (moveTo === 'right') {
        move(0, 1);
      } else if (moveTo === 'left') {
        move(0, -1);
      }

      focusGrid();
    },
    [
      activeCell,
      columns,
      columnIndex,
      ctx,
      doc,
      move,
      focusGrid,
      rowIndex,
      visibleRowIds,
      isViewActive,
      rows,
      select,
      activeBlock,
    ],
  );

  const handleCancelEdit = useCallback(() => {
    setEditing(null);
    focusGrid();
  }, [focusGrid]);

  const startEditing = useCallback(
    (initialText = null) => {
      if (!canWrite || !activeCell) {
        return;
      }

      const column = columns[columnIndex];

      setAnchor(null);

      if (column.type === 'checkbox') {
        const row = visibleRows[rowIndex];

        setCell(doc, activeCell.rowId, activeCell.colId, !row.cells[activeCell.colId]);
        return;
      }

      setEditing({ initialText });
    },
    [canWrite, activeCell, columns, columnIndex, visibleRows, rowIndex, doc],
  );

  const handleUndo = useCallback(() => {
    undoManager.undo();
    focusGrid();
  }, [undoManager, focusGrid]);

  const handleRedo = useCallback(() => {
    undoManager.redo();
    focusGrid();
  }, [undoManager, focusGrid]);

  // Merges the selected range. Its rows run from the top row to the bottom row in sheet order, so
  // rows hidden in between are part of the merge (as in Google Sheets).
  const handleMerge = () => {
    if (!canMerge) {
      return;
    }

    const top = rowIds.indexOf(visibleRowIds[rangeBounds.top]);
    const bottom = rowIds.indexOf(visibleRowIds[rangeBounds.bottom]);
    const docBounds = {
      top: Math.min(top, bottom),
      bottom: Math.max(top, bottom),
      left: rangeBounds.left,
      right: rangeBounds.right,
    };

    mergeCells(
      doc,
      rowIds.slice(docBounds.top, docBounds.bottom + 1),
      columnIds.slice(docBounds.left, docBounds.right + 1),
      getOverlappingMergeIds(merges, rowIds, columnIds, docBounds),
    );

    select(visibleRowIds[rangeBounds.top], columnIds[rangeBounds.left]);
    focusGrid();
  };

  const handleUnmerge = () => {
    if (canWrite && selectedBlock) {
      unmergeCells(doc, [selectedBlock.mergeId]);
      focusGrid();
    }
  };

  // The rows that a row menu acts on: the selected rows when the row is one of them
  const getMenuRowIds = (rowId) => {
    const displayIndex = visibleRowIds.indexOf(rowId);

    if (
      isMulti &&
      rangeBounds.bottom > rangeBounds.top &&
      displayIndex >= rangeBounds.top &&
      displayIndex <= rangeBounds.bottom
    ) {
      return getBoundsRowIds(rangeBounds, visibleRowIds);
    }

    return [rowId];
  };

  const handleHideRows = (ids) => {
    setRowsHidden(doc, ids, true);

    if (active && ids.includes(active.rowId)) {
      setActive(null);
      setAnchor(null);
    }

    focusGrid();
  };

  const handleShowRows = (ids) => {
    setRowsHidden(doc, ids, false);
    focusGrid();
  };

  const clearSelection = () => {
    if (canWrite && selBounds) {
      clearRange(
        doc,
        getBoundsRowIds(selBounds, visibleRowIds),
        getBoundsColumnIds(selBounds, columnIds),
        canWrite,
      );
    }
  };

  const handleKeyDown = (event) => {
    if (editing) {
      return;
    }

    const isModifier = event.ctrlKey || event.metaKey;

    if (isModifier && event.key.toLowerCase() === 'z') {
      event.preventDefault();

      if (canWrite) {
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }

      return;
    }

    if (isModifier && event.key.toLowerCase() === 'y') {
      event.preventDefault();

      if (canWrite) {
        handleRedo();
      }

      return;
    }

    if (isModifier && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      selectAll();
      return;
    }

    if (isModifier || event.altKey) {
      return;
    }

    const go = event.shiftKey && activeCell ? extend : move;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        go(1, 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        go(-1, 0);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        go(0, -1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        go(0, 1);
        break;
      case 'Tab':
        if (activeCell) {
          const isEdge = event.shiftKey
            ? rowIndex === 0 && columnIndex === 0
            : rowIndex === visibleRowIds.length - 1 && columnIndex === columnIds.length - 1;

          if (!isEdge) {
            event.preventDefault();

            if (event.shiftKey) {
              move(columnIndex === 0 ? -1 : 0, columnIndex === 0 ? columnIds.length - 1 : -1);
            } else {
              move(
                columnIndex === columnIds.length - 1 ? 1 : 0,
                columnIndex === columnIds.length - 1 ? -(columnIds.length - 1) : 1,
              );
            }
          }
        }

        break;
      case 'Enter':
      case 'F2':
        event.preventDefault();
        startEditing();
        break;
      case 'Escape':
        if (anchor) {
          setAnchor(null);
        } else {
          setActive(null);
        }

        break;
      case 'Delete':
      case 'Backspace':
        if (canWrite && selBounds) {
          event.preventDefault();
          clearSelection();
        }

        break;
      case ' ':
        if (activeCell && columns[columnIndex].type === 'checkbox') {
          event.preventDefault();
          startEditing();
        }

        break;
      default:
        if (event.key.length === 1 && activeCell && canWrite) {
          const { type } = columns[columnIndex];

          if (type === 'select' || type === 'person') {
            event.preventDefault();
            startEditing();
          } else if (type !== 'checkbox') {
            event.preventDefault();
            startEditing(event.key);
          }
        }
    }
  };

  const handleCopy = (event) => {
    if (editing || !selBounds) {
      return;
    }

    event.clipboardData.setData('text/plain', buildRangeTsv(columns, visibleRows, selBounds, ctx));
    event.preventDefault();
  };

  const handleCut = (event) => {
    if (editing || !selBounds) {
      return;
    }

    event.preventDefault();

    if (!canWrite) {
      return;
    }

    event.clipboardData.setData('text/plain', buildRangeTsv(columns, visibleRows, selBounds, ctx));
    clearSelection();
  };

  const handlePaste = (event) => {
    if (editing || !canWrite || !activeCell || !selBounds) {
      return;
    }

    const text = event.clipboardData.getData('text/plain');

    if (!text) {
      return;
    }

    event.preventDefault();

    const table = parseTsv(text);

    // A trailing newline (spreadsheets add one) is not an extra row
    if (table.length > 1 && table[table.length - 1].every((value) => value === '')) {
      table.pop();
    }

    // One value over a multi-cell range fills the whole range
    if (isMulti && table.length === 1 && table[0].length === 1) {
      fillRange(
        doc,
        getBoundsRowIds(selBounds, visibleRowIds),
        getBoundsColumnIds(selBounds, columnIds),
        table[0][0],
        ctx,
        canWrite,
      );

      return;
    }

    const maxRows = MAX_ROWS - rows.length + (visibleRowIds.length - selBounds.top);

    pasteRange(
      doc,
      visibleRowIds,
      columnIds,
      selBounds.top,
      selBounds.left,
      table.slice(0, maxRows),
      ctx,
    );
  };

  const handleCellClick = (event, rowId, colId) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    // Shift+click was handled on pointer down
    if (event.shiftKey && activeCell && !editing) {
      return;
    }

    const isAlreadyActive =
      downWasActiveRef.current !== null
        ? downWasActiveRef.current
        : !!activeCell && activeCell.rowId === rowId && activeCell.colId === colId && !isMulti;

    downWasActiveRef.current = null;

    select(rowId, colId);

    // Tap an already selected cell to edit it (no double click on touch screens)
    if (isAlreadyActive && !editing) {
      startEditing();
    }
  };

  /* Range selection by pointer: mouse drag, or touch long-press then drag */

  const findTarget = (x, y, focus) => {
    const element = document.elementFromPoint(x, y);

    if (!element || !scrollerRef.current || !scrollerRef.current.contains(element)) {
      return null;
    }

    const cell = element.closest('[data-row-id][data-col-id]');

    if (cell) {
      return { rowId: cell.dataset.rowId, colId: cell.dataset.colId };
    }

    const rowHeader = element.closest('[data-row-header]');

    if (rowHeader && focus) {
      return { rowId: rowHeader.dataset.rowHeader, colId: focus.colId };
    }

    const columnHeader = element.closest('[data-column-header]');

    if (columnHeader && focus) {
      return { rowId: focus.rowId, colId: columnHeader.dataset.columnHeader };
    }

    return null;
  };

  const updateDrag = () => {
    const drag = dragRef.current;
    const target = findTarget(drag.x, drag.y, drag.last);

    if (
      target &&
      (!drag.last || drag.last.rowId !== target.rowId || drag.last.colId !== target.colId)
    ) {
      drag.last = target;
      applyRange(drag.anchor, target);
    }
  };

  const stopDrag = () => {
    const drag = dragRef.current;

    drag.isActive = false;
    cancelAnimationFrame(drag.raf);
    clearTimeout(longPressRef.current.timer);
    longPressRef.current.timer = null;

    if (listenersRef.current) {
      window.removeEventListener('pointermove', listenersRef.current.move);
      window.removeEventListener('pointerup', listenersRef.current.up);
      window.removeEventListener('pointercancel', listenersRef.current.up);
      listenersRef.current = null;
    }
  };

  const startDrag = (anchorCell, event, isTouch) => {
    const drag = dragRef.current;

    drag.isActive = true;
    drag.isTouch = isTouch;
    drag.anchor = anchorCell;
    drag.last = anchorCell;
    drag.x = event.clientX;
    drag.y = event.clientY;

    // Scrolls the grid while the pointer is near its edges
    const tick = () => {
      if (!drag.isActive || !scrollerRef.current) {
        return;
      }

      const rect = scrollerRef.current.getBoundingClientRect();
      const speed = (distance) =>
        Math.ceil((Math.min(EDGE_ZONE, distance) / EDGE_ZONE) * MAX_SCROLL_SPEED);
      const left = rect.left + ROW_HEADER_WIDTH + EDGE_ZONE;
      const top = rect.top + 44 + EDGE_ZONE;
      let dx = 0;
      let dy = 0;

      if (drag.x > rect.right - EDGE_ZONE) {
        dx = speed(drag.x - (rect.right - EDGE_ZONE));
      } else if (drag.x < left) {
        dx = -speed(left - drag.x);
      }

      if (drag.y > rect.bottom - EDGE_ZONE) {
        dy = speed(drag.y - (rect.bottom - EDGE_ZONE));
      } else if (drag.y < top) {
        dy = -speed(top - drag.y);
      }

      if (dx || dy) {
        scrollerRef.current.scrollLeft += dx;
        scrollerRef.current.scrollTop += dy;
        updateDrag();
      }

      drag.raf = requestAnimationFrame(tick);
    };

    drag.raf = requestAnimationFrame(tick);
  };

  const handleCellPointerDown = (event, rowId, colId) => {
    if (editing || event.target.closest('input, textarea, select') || event.button > 0) {
      return;
    }

    const cell = { rowId, colId };
    const isTouch = event.pointerType === 'touch';

    stopDrag();

    const handleMove = (moveEvent) => {
      const drag = dragRef.current;

      if (drag.isActive) {
        drag.x = moveEvent.clientX;
        drag.y = moveEvent.clientY;
        updateDrag();
      } else if (
        longPressRef.current.timer &&
        Math.hypot(
          moveEvent.clientX - longPressRef.current.x,
          moveEvent.clientY - longPressRef.current.y,
        ) > LONG_PRESS_SLOP
      ) {
        stopDrag();
      }
    };

    const handleUp = () => {
      if (dragRef.current.isActive && dragRef.current.isTouch) {
        suppressClickRef.current = true;

        setTimeout(() => {
          suppressClickRef.current = false;
        }, 100);
      }

      stopDrag();
    };

    listenersRef.current = { move: handleMove, up: handleUp };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    if (isTouch) {
      // A one-finger drag scrolls; only a long press starts a range
      longPressRef.current = {
        x: event.clientX,
        y: event.clientY,
        timer: setTimeout(() => {
          longPressRef.current.timer = null;
          select(rowId, colId);
          focusGrid();
          startDrag(cell, event, true);

          if (navigator.vibrate) {
            navigator.vibrate(10);
          }
        }, LONG_PRESS_MS),
      };

      return;
    }

    const isSame = !!activeCell && activeCell.rowId === rowId && activeCell.colId === colId;

    if (event.shiftKey && activeCell) {
      const from = anchor || activeCell;

      downWasActiveRef.current = false;
      applyRange(from, cell);
      startDrag(from, event, false);
    } else {
      downWasActiveRef.current = isSame && !isMulti;
      select(rowId, colId);
      startDrag(cell, event, false);
    }
  };

  useEffect(() => {
    const element = scrollerRef.current;

    // Once a long press started a range, the finger must not scroll the grid
    const handleTouchMove = (event) => {
      if (dragRef.current.isActive && dragRef.current.isTouch && event.cancelable) {
        event.preventDefault();
      }
    };

    element.addEventListener('touchmove', handleTouchMove, {
      passive: false,
    });

    return () => {
      element.removeEventListener('touchmove', handleTouchMove);
      stopDrag();
    };
  }, []);

  const handleAddRow = (index) => {
    if (rows.length >= MAX_ROWS) {
      return;
    }

    const rowId = addRow(doc, index);

    if (columnIds[0] && !isViewActive) {
      select(rowId, columnIds[0]);
    }

    focusGrid();
  };

  const handleAddColumn = () => {
    if (columns.length < MAX_COLUMNS) {
      addColumn(doc, null, {
        name: t('common.columnN', { number: columns.length + 1 }),
      });
    }
  };

  const openColumnMenu = (columnId, event) => {
    setMenu({ columnId, rect: event.currentTarget.getBoundingClientRect() });
  };

  const handleResizeStart = (column, event) => {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startWidth = column.width;
    let width = startWidth;

    const handleMove = (moveEvent) => {
      width = Math.max(
        MIN_COLUMN_WIDTH,
        Math.min(MAX_COLUMN_WIDTH, startWidth + moveEvent.clientX - startX),
      );
      setResizing({ columnId: column.id, width });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);

      setResizing(null);

      if (width !== startWidth) {
        setColumnWidth(doc, column.id, width);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const getWidth = (column) =>
    resizing && resizing.columnId === column.id ? resizing.width : column.width;

  const template = `${ROW_HEADER_WIDTH}px ${columns
    .map((column) => `${getWidth(column)}px`)
    .join(' ')} ${ADD_COLUMN_WIDTH}px`;

  const menuColumn = menu ? columns.find((column) => column.id === menu.columnId) : null;
  const menuColumnIndex = menuColumn ? columns.indexOf(menuColumn) : -1;
  const rowMenuRow = rowMenu ? rows.find((row) => row.id === rowMenu.rowId) : null;
  const rowMenuIndex = rowMenuRow ? rows.indexOf(rowMenuRow) : -1;

  const presenceNodeContent =
    remoteUsers.length > 0 ? (
      <div className={styles.presence} data-testid="sheet-presence">
        {remoteUsers.map((user) => (
          <span
            key={user.id}
            title={user.name}
            className={styles.presenceUser}
            style={{ background: user.color }}
          >
            {getInitials(user.name)}
          </span>
        ))}
      </div>
    ) : null;

  const handleDragEnd = () => setDrop(null);

  return (
    <div ref={rootRef} className={styles.wrapper}>
      {presenceNode && presenceNodeContent && createPortal(presenceNodeContent, presenceNode)}
      <ViewTools
        columns={columns}
        view={view}
        canWrite={canWrite}
        canUndo={undoState.canUndo}
        canRedo={undoState.canRedo}
        onViewChange={setView}
        onUndo={handleUndo}
        onRedo={handleRedo}
      >
        {isMulti && (
          <span className={styles.selectionCount} aria-live="polite">
            {t('common.cellsSelected', { count: getBoundsSize(rangeBounds) })}
          </span>
        )}
        {canMerge && (
          <button type="button" className={styles.toolButton} onClick={handleMerge}>
            {t('action.mergeCells')}
          </button>
        )}
        {canWrite && isMulti && !canMerge && (
          <span className={styles.selectionCount} title={t('common.mergeNeedsNoView')}>
            {t('common.mergeNeedsNoView')}
          </span>
        )}
        {canWrite && selectedBlock && (
          <button type="button" className={styles.toolButton} onClick={handleUnmerge}>
            {t('action.unmergeCells')}
          </button>
        )}
        {hiddenCount > 0 && (
          <span className={styles.selectionCount}>
            {t('common.hiddenRows', { count: hiddenCount })}
          </span>
        )}
        {canWrite && hiddenCount > 0 && (
          <button
            type="button"
            className={styles.toolButton}
            onClick={() => handleShowRows(rows.filter((row) => row.hidden).map((row) => row.id))}
          >
            {t('action.showAllRows')}
          </button>
        )}
      </ViewTools>
      <div className={styles.scrollArea}>
        <div
          ref={scrollerRef}
          role="grid"
          tabIndex={0}
          aria-label={t('common.sheetGrid')}
          aria-rowcount={visibleRows.length + 1}
          aria-colcount={columns.length}
          className={styles.scroller}
          onKeyDown={handleKeyDown}
          onCopy={handleCopy}
          onCut={handleCut}
          onPaste={handlePaste}
        >
          <div className={styles.grid} style={{ gridTemplateColumns: template }}>
            <div role="row" className={styles.contents}>
              <div role="columnheader" className={classNames(styles.headerCell, styles.corner)}>
                <button
                  type="button"
                  aria-label={t('common.selectAll')}
                  className={styles.addButton}
                  onClick={selectAll}
                />
              </div>
              {columns.map((column, index) => (
                <div
                  key={column.id}
                  role="columnheader"
                  data-column-header={column.id}
                  tabIndex={-1}
                  draggable={canWrite}
                  className={classNames(
                    styles.headerCell,
                    index === 0 && styles.frozen,
                    !!selBounds &&
                      index >= selBounds.left &&
                      index <= selBounds.right &&
                      styles.headerSelected,
                    drop &&
                      drop.kind === 'column' &&
                      drop.id === column.id &&
                      (drop.after ? styles.dropAfterX : styles.dropBeforeX),
                  )}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/x-sheet-column', column.id);
                    // eslint-disable-next-line no-param-reassign
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(event) => {
                    if (event.dataTransfer.types.includes('text/x-sheet-column')) {
                      event.preventDefault();
                      setDrop({
                        kind: 'column',
                        id: column.id,
                        after: isAfterMidpoint(event, true),
                      });
                    }
                  }}
                  onDrop={(event) => {
                    const draggedId = event.dataTransfer.getData('text/x-sheet-column');

                    if (draggedId && draggedId !== column.id) {
                      event.preventDefault();
                      moveColumn(
                        doc,
                        draggedId,
                        getDropIndex(columnIds, draggedId, column.id, isAfterMidpoint(event, true)),
                      );
                    }

                    setDrop(null);
                  }}
                  onDragEnd={handleDragEnd}
                >
                  <button
                    type="button"
                    aria-label={t('common.selectColumn', { name: column.name })}
                    className={styles.headerLabel}
                    onClick={(event) => selectColumn(column.id, event.shiftKey)}
                  >
                    <span className={styles.typeIcon} aria-hidden="true">
                      {TYPE_ICONS[column.type]}
                    </span>
                    <span className={styles.headerName}>
                      {column.name || t('common.untitledColumn')}
                    </span>
                    {view.sort && view.sort.columnId === column.id && (
                      <span aria-hidden="true">{view.sort.direction === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={t('common.columnActions')}
                    className={styles.headerMenuButton}
                    onClick={(event) => openColumnMenu(column.id, event)}
                  >
                    ▾
                  </button>
                  {canWrite && (
                    <div
                      className={styles.resizeHandle}
                      draggable
                      onDragStart={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      onPointerDown={(event) => handleResizeStart(column, event)}
                    />
                  )}
                </div>
              ))}
              <div className={styles.headerCell}>
                {canWrite && (
                  <button
                    type="button"
                    aria-label={t('action.addColumn')}
                    disabled={columns.length >= MAX_COLUMNS}
                    className={styles.addButton}
                    onClick={handleAddColumn}
                  >
                    +
                  </button>
                )}
              </div>
            </div>
            {visibleRows.map((row, displayIndex) => {
              const rowNumber = isViewActive ? displayIndex + 1 : rowNumberById[row.id];
              const hiddenRuns = isViewActive ? null : hiddenRunsByRowId[row.id];

              return (
                <div
                  key={row.id}
                  role="row"
                  aria-rowindex={displayIndex + 2}
                  className={styles.contents}
                >
                  <div
                    role="rowheader"
                    data-row-header={row.id}
                    tabIndex={-1}
                    draggable={canWrite && !isViewActive}
                    className={classNames(
                      styles.rowHeader,
                      !!selBounds &&
                        displayIndex >= selBounds.top &&
                        displayIndex <= selBounds.bottom &&
                        styles.headerSelected,
                      drop &&
                        drop.kind === 'row' &&
                        drop.id === row.id &&
                        (drop.after ? styles.dropAfterY : styles.dropBeforeY),
                    )}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/x-sheet-row', row.id);
                      // eslint-disable-next-line no-param-reassign
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(event) => {
                      if (event.dataTransfer.types.includes('text/x-sheet-row')) {
                        event.preventDefault();
                        setDrop({
                          kind: 'row',
                          id: row.id,
                          after: isAfterMidpoint(event, false),
                        });
                      }
                    }}
                    onDrop={(event) => {
                      const draggedId = event.dataTransfer.getData('text/x-sheet-row');

                      if (draggedId && draggedId !== row.id) {
                        event.preventDefault();
                        moveRow(
                          doc,
                          draggedId,
                          getDropIndex(
                            rows.map((item) => item.id),
                            draggedId,
                            row.id,
                            isAfterMidpoint(event, false),
                          ),
                        );
                      }

                      setDrop(null);
                    }}
                    onDragEnd={handleDragEnd}
                  >
                    {hiddenRuns &&
                      ['above', 'below']
                        .filter((side) => hiddenRuns[side])
                        .map((side) => (
                          <button
                            key={side}
                            type="button"
                            disabled={!canWrite}
                            title={t('common.showHiddenRows', { count: hiddenRuns[side].length })}
                            aria-label={t('common.showHiddenRows', {
                              count: hiddenRuns[side].length,
                            })}
                            className={classNames(
                              styles.hiddenMarker,
                              side === 'above'
                                ? styles.hiddenMarkerAbove
                                : styles.hiddenMarkerBelow,
                            )}
                            onClick={() => handleShowRows(hiddenRuns[side])}
                          >
                            {side === 'above' ? '▴' : '▾'}
                          </button>
                        ))}
                    <div className={styles.rowHeaderInner}>
                      <button
                        type="button"
                        aria-label={t('common.selectRow', {
                          number: rowNumber,
                        })}
                        className={styles.rowNumber}
                        onClick={(event) => selectRow(row.id, event.shiftKey)}
                      >
                        {rowNumber}
                      </button>
                      <button
                        type="button"
                        aria-label={t('common.rowActions', {
                          number: rowNumber,
                        })}
                        className={classNames(styles.headerMenuButton, styles.rowMenuButton)}
                        onClick={(event) =>
                          setRowMenu({
                            rowId: row.id,
                            rect: event.currentTarget.getBoundingClientRect(),
                          })
                        }
                      >
                        ⋯
                      </button>
                    </div>
                  </div>
                  {columns.map((column, index) => {
                    const block = mergeLayout.blockAt(displayIndex, index);

                    // A cell covered by a merge is drawn by the merge's top-left cell
                    if (block && (block.top !== displayIndex || block.left !== index)) {
                      return null;
                    }

                    const key = `${row.id}:${column.id}`;
                    const isActive =
                      !!activeCell && activeCell.rowId === row.id && activeCell.colId === column.id;
                    const isEditing = isActive && !!editing;
                    const isSelected = isMulti && isInBounds(rangeBounds, displayIndex, index);
                    const remoteUser = remoteByCell[key];
                    const value = row.cells[column.id];
                    const bottom = block ? block.bottom : displayIndex;
                    const right = block ? block.right : index;

                    // Placed explicitly: the cells after it flow around the block
                    const mergeStyle = block && {
                      gridRow: `${displayIndex + 2} / span ${block.bottom - block.top + 1}`,
                      gridColumn: `${index + 2} / span ${block.right - block.left + 1}`,
                      height: 'auto',
                    };

                    return (
                      // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                      <div
                        key={column.id}
                        role="gridcell"
                        tabIndex={-1}
                        aria-selected={isActive}
                        data-cell={key}
                        data-row-id={row.id}
                        data-col-id={column.id}
                        className={classNames(
                          styles.cell,
                          index === 0 && right === 0 && styles.frozen,
                          !!block && styles.cellMerged,
                          isSelected && !isActive && styles.cellSelected,
                          isSelected && displayIndex === rangeBounds.top && styles.rangeTop,
                          isSelected && bottom === rangeBounds.bottom && styles.rangeBottom,
                          isSelected && index === rangeBounds.left && styles.rangeLeft,
                          isSelected && right === rangeBounds.right && styles.rangeRight,
                          isActive && styles.cellActive,
                          !!remoteUser && styles.cellRemote,
                        )}
                        style={
                          mergeStyle || remoteUser
                            ? {
                                ...mergeStyle,
                                ...(remoteUser && { '--remote-color': remoteUser.color }),
                              }
                            : undefined
                        }
                        onPointerDown={(event) => handleCellPointerDown(event, row.id, column.id)}
                        onClick={(event) => handleCellClick(event, row.id, column.id)}
                        onDoubleClick={() => startEditing()}
                      >
                        {column.type === 'checkbox' ? (
                          <label className={styles.checkboxLabel} htmlFor={`cell-checkbox-${key}`}>
                            <input
                              id={`cell-checkbox-${key}`}
                              type="checkbox"
                              checked={value === true}
                              disabled={!canWrite}
                              aria-label={column.name}
                              className={styles.checkbox}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => {
                                select(row.id, column.id);
                                setCell(doc, row.id, column.id, event.target.checked);
                              }}
                            />
                          </label>
                        ) : (
                          !isEditing && (
                            <CellValue
                              column={column}
                              value={value}
                              users={users}
                              language={i18n.language}
                            />
                          )
                        )}
                        {isEditing && (
                          <CellEditor
                            sheetId={sheetId}
                            column={column}
                            value={value}
                            users={users}
                            initialText={editing.initialText}
                            onCommit={handleCommit}
                            onCancel={handleCancelEdit}
                          />
                        )}
                        {remoteUser && (
                          <span className={styles.remoteLabel}>{remoteUser.name}</span>
                        )}
                      </div>
                    );
                  })}
                  <div className={styles.cellFiller} />
                </div>
              );
            })}
          </div>
          {canWrite && (
            <button
              type="button"
              disabled={rows.length >= MAX_ROWS}
              className={styles.newRow}
              onClick={() => handleAddRow(null)}
            >
              + {t('action.newRow')}
            </button>
          )}
        </div>
        <JumpToBottomButton scrollerRef={scrollerRef} />
      </div>
      {menuColumn && (
        <ColumnMenu
          column={menuColumn}
          anchorRect={menu.rect}
          container={rootRef.current}
          canWrite={canWrite}
          isFirst={menuColumnIndex === 0}
          isLast={menuColumnIndex === columns.length - 1}
          sortDirection={
            view.sort && view.sort.columnId === menuColumn.id ? view.sort.direction : null
          }
          onRename={(name) => renameColumn(doc, menuColumn.id, name)}
          onTypeChange={(type) => setColumnType(doc, menuColumn.id, type, ctx)}
          onOptionsChange={(options) => setColumnOptions(doc, menuColumn.id, options)}
          onMove={(delta) => moveColumn(doc, menuColumn.id, menuColumnIndex + delta)}
          onSort={(direction) =>
            setView((prev) => ({
              ...prev,
              sort: direction ? { columnId: menuColumn.id, direction } : null,
            }))
          }
          onDelete={() => deleteColumn(doc, menuColumn.id)}
          onClose={() => setMenu(null)}
        />
      )}
      {rowMenuRow && (
        <RowMenu
          rect={rowMenu.rect}
          container={rootRef.current}
          canWrite={canWrite}
          canMove={!isViewActive}
          hideCount={getMenuRowIds(rowMenuRow.id).length}
          onHide={() => handleHideRows(getMenuRowIds(rowMenuRow.id))}
          isFirst={rowMenuIndex === 0}
          isLast={rowMenuIndex === rows.length - 1}
          canAdd={rows.length < MAX_ROWS}
          onInsert={(offset) => handleAddRow(rowMenuIndex + offset)}
          onMove={(delta) => moveRow(doc, rowMenuRow.id, rowMenuIndex + delta)}
          onDelete={() => deleteRow(doc, rowMenuRow.id)}
          onClose={() => setRowMenu(null)}
        />
      )}
    </div>
  );
});

// The actions of a row: insert, move, hide and delete
const RowMenu = React.memo(
  ({
    rect,
    container,
    canWrite,
    canMove,
    hideCount,
    isFirst,
    isLast,
    canAdd,
    onInsert,
    onMove,
    onHide,
    onDelete,
    onClose,
  }) => {
    const [t] = useTranslation();
    const menuRef = useRef(null);

    useEffect(() => {
      const handlePointerDown = (event) => {
        if (menuRef.current && !menuRef.current.contains(event.target)) {
          onClose();
        }
      };

      const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
          onClose();
        }
      };

      document.addEventListener('pointerdown', handlePointerDown, true);
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.removeEventListener('pointerdown', handlePointerDown, true);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }, [onClose]);

    if (!canWrite) {
      return null;
    }

    const run = (fn) => () => {
      fn();
      onClose();
    };

    return createPortal(
      <div
        ref={menuRef}
        role="menu"
        className={classNames(styles.columnMenu, styles.rowMenu)}
        style={{ top: rect.bottom + 4, left: rect.left }}
      >
        {canAdd && (
          <>
            <button
              type="button"
              role="menuitem"
              className={styles.menuButton}
              onClick={run(() => onInsert(0))}
            >
              {t('action.insertRowAbove')}
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.menuButton}
              onClick={run(() => onInsert(1))}
            >
              {t('action.insertRowBelow')}
            </button>
          </>
        )}
        {canMove && !isFirst && (
          <button
            type="button"
            role="menuitem"
            className={styles.menuButton}
            onClick={run(() => onMove(-1))}
          >
            {t('action.moveUp')}
          </button>
        )}
        {canMove && !isLast && (
          <button
            type="button"
            role="menuitem"
            className={styles.menuButton}
            onClick={run(() => onMove(1))}
          >
            {t('action.moveDown')}
          </button>
        )}
        <button type="button" role="menuitem" className={styles.menuButton} onClick={run(onHide)}>
          {hideCount > 1 ? t('action.hideRows', { count: hideCount }) : t('action.hideRow')}
        </button>
        <button type="button" role="menuitem" className={styles.menuDanger} onClick={run(onDelete)}>
          {t('action.deleteRow')}
        </button>
      </div>,
      container || document.body,
    );
  },
);

RowMenu.propTypes = {
  rect: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  container: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  canWrite: PropTypes.bool.isRequired,
  canMove: PropTypes.bool.isRequired,
  hideCount: PropTypes.number.isRequired,
  isFirst: PropTypes.bool.isRequired,
  isLast: PropTypes.bool.isRequired,
  canAdd: PropTypes.bool.isRequired,
  onInsert: PropTypes.func.isRequired,
  onMove: PropTypes.func.isRequired,
  onHide: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

RowMenu.defaultProps = {
  container: null,
};

SheetGrid.propTypes = {
  sheetId: PropTypes.string.isRequired,
  doc: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  awareness: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  undoManager: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  canWrite: PropTypes.bool.isRequired,
  presenceNode: PropTypes.object, // eslint-disable-line react/forbid-prop-types
};

SheetGrid.defaultProps = {
  presenceNode: null,
};

export default SheetGrid;
