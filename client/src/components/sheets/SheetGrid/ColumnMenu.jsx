/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { COLUMN_TYPES, createOption, OPTION_COLORS } from '../../../utils/sheet-doc';

import styles from './SheetGrid.module.scss';

const MENU_WIDTH = 280;

// The menu of a column: rename, type, options of a select, sort, move and delete. Rendered in a
// portal (the grid scrolls) next to the header it belongs to.
const ColumnMenu = React.memo(
  ({
    column,
    anchorRect,
    container,
    canWrite,
    isFirst,
    isLast,
    sortDirection,
    onRename,
    onTypeChange,
    onOptionsChange,
    onMove,
    onSort,
    onDelete,
    onClose,
  }) => {
    const [t] = useTranslation();

    const menuRef = useRef(null);

    const [name, setName] = useState(column.name);
    const [isDeleteConfirm, setIsDeleteConfirm] = useState(false);

    // Latest typed text, kept in refs so a close can commit it before the inputs unmount
    const nameRef = useRef(column.name);
    const optionDraftsRef = useRef(new Map());
    const commitPendingRef = useRef(null);

    useEffect(() => {
      const handlePointerDown = (event) => {
        if (menuRef.current && !menuRef.current.contains(event.target)) {
          // Click outside commits pending edits; Escape (below) discards them
          if (commitPendingRef.current) {
            commitPendingRef.current();
          }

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

    const commitName = () => {
      const cleanName = nameRef.current.trim();

      if (canWrite && cleanName !== column.name) {
        onRename(cleanName);
      }
    };

    const commitPending = () => {
      commitName();

      const patches = new Map();

      optionDraftsRef.current.forEach((draft, id) => {
        const option = column.options.find((item) => item.id === id);
        const cleanName = draft.trim();

        if (option && cleanName && cleanName !== option.name) {
          patches.set(id, cleanName);
        }
      });

      optionDraftsRef.current.clear();

      if (canWrite && patches.size > 0) {
        onOptionsChange(
          column.options.map((option) =>
            patches.has(option.id) ? { ...option, name: patches.get(option.id) } : option,
          ),
        );
      }
    };

    commitPendingRef.current = commitPending;

    const updateOption = (id, patch) => {
      onOptionsChange(
        column.options.map((option) => (option.id === id ? { ...option, ...patch } : option)),
      );
    };

    const left = Math.max(8, Math.min(anchorRect.left, window.innerWidth - MENU_WIDTH - 8));

    return createPortal(
      <div
        ref={menuRef}
        role="dialog"
        aria-label={t('common.columnMenu')}
        className={styles.columnMenu}
        style={{ top: anchorRect.bottom + 4, left, width: MENU_WIDTH }}
      >
        <label htmlFor="sheet-column-name" className={styles.menuLabel}>
          {t('common.columnName')}
          <input
            id="sheet-column-name"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            value={name}
            readOnly={!canWrite}
            maxLength={255}
            className={styles.menuInput}
            onChange={(event) => {
              nameRef.current = event.target.value;
              setName(event.target.value);
            }}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                commitName();
                onClose();
              }
            }}
          />
        </label>
        <label htmlFor="sheet-column-type" className={styles.menuLabel}>
          {t('common.columnType')}
          <select
            id="sheet-column-type"
            value={column.type}
            disabled={!canWrite}
            className={styles.menuInput}
            onChange={(event) => onTypeChange(event.target.value)}
          >
            {COLUMN_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`common.columnType_${type}`)}
              </option>
            ))}
          </select>
        </label>
        {column.type === 'select' && (
          <div className={styles.optionsEditor}>
            <div className={styles.menuLabel}>{t('common.options')}</div>
            {column.options.map((option) => (
              <div key={option.id} className={styles.optionRow}>
                <button
                  type="button"
                  disabled={!canWrite}
                  aria-label={t('common.changeColor')}
                  className={styles.colorSwatch}
                  style={{ background: option.color }}
                  onClick={() => {
                    const index = OPTION_COLORS.indexOf(option.color);
                    updateOption(option.id, {
                      color: OPTION_COLORS[(index + 1) % OPTION_COLORS.length],
                    });
                  }}
                />
                <input
                  defaultValue={option.name}
                  readOnly={!canWrite}
                  maxLength={255}
                  aria-label={t('common.optionName')}
                  className={styles.menuInput}
                  onChange={(event) => optionDraftsRef.current.set(option.id, event.target.value)}
                  onBlur={(event) => {
                    optionDraftsRef.current.delete(option.id);

                    const cleanName = event.target.value.trim();

                    if (cleanName && cleanName !== option.name) {
                      updateOption(option.id, { name: cleanName });
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.target.blur();
                    }
                  }}
                />
                {canWrite && (
                  <button
                    type="button"
                    aria-label={t('action.delete')}
                    className={styles.menuIconButton}
                    onClick={() =>
                      onOptionsChange(column.options.filter((item) => item.id !== option.id))
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {canWrite && (
              <button
                type="button"
                className={styles.menuButton}
                onClick={() =>
                  onOptionsChange([
                    ...column.options,
                    createOption(
                      t('common.optionN', { number: column.options.length + 1 }),
                      column.options.length,
                    ),
                  ])
                }
              >
                + {t('action.addOption')}
              </button>
            )}
          </div>
        )}
        <div className={styles.menuActions}>
          <button
            type="button"
            aria-pressed={sortDirection === 'asc'}
            className={styles.menuButton}
            onClick={() => onSort(sortDirection === 'asc' ? null : 'asc')}
          >
            {t('action.sortAscending')}
          </button>
          <button
            type="button"
            aria-pressed={sortDirection === 'desc'}
            className={styles.menuButton}
            onClick={() => onSort(sortDirection === 'desc' ? null : 'desc')}
          >
            {t('action.sortDescending')}
          </button>
          {canWrite && !isFirst && (
            <button type="button" className={styles.menuButton} onClick={() => onMove(-1)}>
              {t('action.moveLeft')}
            </button>
          )}
          {canWrite && !isLast && (
            <button type="button" className={styles.menuButton} onClick={() => onMove(1)}>
              {t('action.moveRight')}
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              className={styles.menuDanger}
              onClick={() => {
                if (isDeleteConfirm) {
                  onDelete();
                  onClose();
                } else {
                  setIsDeleteConfirm(true);
                }
              }}
            >
              {isDeleteConfirm ? t('common.clickAgainToConfirm') : t('action.deleteColumn')}
            </button>
          )}
        </div>
      </div>,
      container || document.body,
    );
  },
);

ColumnMenu.propTypes = {
  column: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  anchorRect: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  container: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  canWrite: PropTypes.bool.isRequired,
  isFirst: PropTypes.bool.isRequired,
  isLast: PropTypes.bool.isRequired,
  sortDirection: PropTypes.string,
  onRename: PropTypes.func.isRequired,
  onTypeChange: PropTypes.func.isRequired,
  onOptionsChange: PropTypes.func.isRequired,
  onMove: PropTypes.func.isRequired,
  onSort: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

ColumnMenu.defaultProps = {
  container: null,
  sortDirection: null,
};

export default ColumnMenu;
