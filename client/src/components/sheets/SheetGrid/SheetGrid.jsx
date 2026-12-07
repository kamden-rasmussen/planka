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
  addColumn,
  addRow,
  applyView,
  coerceValue,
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
  MIN_COLUMN_WIDTH,
  MAX_COLUMN_WIDTH,
} from '../../../utils/sheet-doc';
import { CellEditor, CellValue } from './Cell';
import ColumnMenu from './ColumnMenu';
import ViewTools from './ViewTools';

import styles from './SheetGrid.module.scss';

const MAX_COLUMNS = 200;
const MAX_ROWS = 20000;
const ROW_HEADER_WIDTH = 48;
const ADD_COLUMN_WIDTH = 48;
const TYPE_ICONS = { text: 'Aa', number: '#', date: 'D', checkbox: '✓', select: '◉', person: '@' };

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
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [rowMenu, setRowMenu] = useState(null);
  const [resizing, setResizing] = useState(null);
  const [drop, setDrop] = useState(null);
  const [remoteStates, setRemoteStates] = useState([]);
  const [undoState, setUndoState] = useState({ canUndo: false, canRedo: false });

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
          .map(([clientId, state]) => ({ clientId, user: state.user, cell: state.cell || null })),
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
  const { columns, rows } = snapshot;

  const isViewActive = !!view.search.trim() || !!view.sort || view.filters.length > 0;

  const visibleRows = useMemo(
    () => applyView(columns, rows, view, ctx),
    [columns, rows, view, ctx],
  );

  const columnIds = useMemo(() => columns.map((column) => column.id), [columns]);
  const visibleRowIds = useMemo(() => visibleRows.map((row) => row.id), [visibleRows]);

  const rowIndex = active ? visibleRowIds.indexOf(active.rowId) : -1;
  const columnIndex = active ? columnIds.indexOf(active.colId) : -1;
  const activeCell = rowIndex !== -1 && columnIndex !== -1 ? active : null;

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
    setActive({ rowId, colId });

    requestAnimationFrame(() => {
      const element =
        scrollerRef.current && scrollerRef.current.querySelector(`[data-cell="${rowId}:${colId}"]`);

      if (element && element.scrollIntoView) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }, []);

  const move = useCallback(
    (deltaRow, deltaColumn) => {
      if (!activeCell) {
        if (visibleRowIds[0] && columnIds[0]) {
          select(visibleRowIds[0], columnIds[0]);
        }

        return;
      }

      const nextRow = Math.max(0, Math.min(visibleRowIds.length - 1, rowIndex + deltaRow));
      const nextColumn = Math.max(0, Math.min(columnIds.length - 1, columnIndex + deltaColumn));

      select(visibleRowIds[nextRow], columnIds[nextColumn]);
    },
    [activeCell, visibleRowIds, columnIds, rowIndex, columnIndex, select],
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
        const isLastRow = rowIndex === visibleRowIds.length - 1;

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

    if (isModifier || event.altKey) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1, 0);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1, 0);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        move(0, -1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        move(0, 1);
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
        setActive(null);
        break;
      case 'Delete':
      case 'Backspace':
        if (canWrite && activeCell) {
          event.preventDefault();
          setCell(doc, activeCell.rowId, activeCell.colId, null);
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
    if (editing || !activeCell) {
      return;
    }

    const value = visibleRows[rowIndex].cells[activeCell.colId];

    event.clipboardData.setData('text/plain', displayValue(columns[columnIndex], value, ctx));
    event.preventDefault();
  };

  const handlePaste = (event) => {
    if (editing || !canWrite || !activeCell) {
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

    const maxRows = MAX_ROWS - rows.length + (visibleRowIds.length - rowIndex);

    pasteRange(doc, visibleRowIds, columnIds, rowIndex, columnIndex, table.slice(0, maxRows), ctx);
  };

  const handleCellClick = (rowId, colId) => {
    const isAlreadyActive = activeCell && activeCell.rowId === rowId && activeCell.colId === colId;

    select(rowId, colId);

    // Tap an already selected cell to edit it (no double click on touch screens)
    if (isAlreadyActive && !editing) {
      startEditing();
    }
  };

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
      addColumn(doc, null, { name: t('common.columnN', { number: columns.length + 1 }) });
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
      />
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
        onPaste={handlePaste}
      >
        <div className={styles.grid} style={{ gridTemplateColumns: template }}>
          <div role="row" className={styles.contents}>
            <div className={classNames(styles.headerCell, styles.corner)} />
            {columns.map((column, index) => (
              <div
                key={column.id}
                role="columnheader"
                tabIndex={-1}
                draggable={canWrite}
                className={classNames(
                  styles.headerCell,
                  index === 0 && styles.frozen,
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
                    setDrop({ kind: 'column', id: column.id, after: isAfterMidpoint(event, true) });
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
                  aria-haspopup="dialog"
                  className={styles.headerButton}
                  onClick={(event) => openColumnMenu(column.id, event)}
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
          {visibleRows.map((row, displayIndex) => (
            <div
              key={row.id}
              role="row"
              aria-rowindex={displayIndex + 2}
              className={styles.contents}
            >
              <div
                role="rowheader"
                tabIndex={-1}
                draggable={canWrite && !isViewActive}
                className={classNames(
                  styles.rowHeader,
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
                    setDrop({ kind: 'row', id: row.id, after: isAfterMidpoint(event, false) });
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
                <button
                  type="button"
                  aria-label={t('common.rowActions', { number: displayIndex + 1 })}
                  className={styles.rowButton}
                  onClick={(event) =>
                    setRowMenu({ rowId: row.id, rect: event.currentTarget.getBoundingClientRect() })
                  }
                >
                  {displayIndex + 1}
                </button>
              </div>
              {columns.map((column, index) => {
                const key = `${row.id}:${column.id}`;
                const isActive =
                  !!activeCell && activeCell.rowId === row.id && activeCell.colId === column.id;
                const isEditing = isActive && !!editing;
                const remoteUser = remoteByCell[key];
                const value = row.cells[column.id];

                return (
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                  <div
                    key={column.id}
                    role="gridcell"
                    tabIndex={-1}
                    aria-selected={isActive}
                    data-cell={key}
                    className={classNames(
                      styles.cell,
                      index === 0 && styles.frozen,
                      isActive && styles.cellActive,
                      !!remoteUser && styles.cellRemote,
                    )}
                    style={remoteUser ? { '--remote-color': remoteUser.color } : undefined}
                    onClick={() => handleCellClick(row.id, column.id)}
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
                    {remoteUser && <span className={styles.remoteLabel}>{remoteUser.name}</span>}
                  </div>
                );
              })}
              <div className={styles.cellFiller} />
            </div>
          ))}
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

// The actions of a row: insert, move and delete
const RowMenu = React.memo(
  ({
    rect,
    container,
    canWrite,
    canMove,
    isFirst,
    isLast,
    canAdd,
    onInsert,
    onMove,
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
  isFirst: PropTypes.bool.isRequired,
  isLast: PropTypes.bool.isRequired,
  canAdd: PropTypes.bool.isRequired,
  onInsert: PropTypes.func.isRequired,
  onMove: PropTypes.func.isRequired,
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
