/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { FILTER_OPS } from '../../../utils/sheet-doc';

import styles from './SheetGrid.module.scss';

const NO_VALUE_OPS = ['empty', 'notEmpty', 'checked', 'unchecked'];

// Search, sort, filter (local to the viewer: the document is never touched), undo and redo
const ViewTools = React.memo(
  ({ columns, view, canWrite, canUndo, canRedo, onViewChange, onUndo, onRedo, children }) => {
    const [t] = useTranslation();

    const [isFilterOpened, setIsFilterOpened] = useState(false);

    const columnById = Object.fromEntries(columns.map((column) => [column.id, column]));

    const updateFilter = (index, patch) => {
      onViewChange({
        ...view,
        filters: view.filters.map((filter, i) => (i === index ? { ...filter, ...patch } : filter)),
      });
    };

    const addFilter = () => {
      const [column] = columns;

      if (column) {
        onViewChange({
          ...view,
          filters: [
            ...view.filters,
            { columnId: column.id, op: FILTER_OPS[column.type][0], value: '' },
          ],
        });

        setIsFilterOpened(true);
      }
    };

    const renderFilterValue = (filter, index) => {
      const column = columnById[filter.columnId];

      if (!column || NO_VALUE_OPS.includes(filter.op)) {
        return null;
      }

      if (column.type === 'select') {
        return (
          <select
            value={filter.value}
            aria-label={t('common.filterValue')}
            className={styles.toolInput}
            onChange={(event) => updateFilter(index, { value: event.target.value })}
          >
            <option value="">{t('common.noValue')}</option>
            {column.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        );
      }

      let type = 'text';

      if (column.type === 'date') {
        type = 'date';
      } else if (column.type === 'number') {
        type = 'number';
      }

      return (
        <input
          type={type}
          value={filter.value}
          aria-label={t('common.filterValue')}
          className={styles.toolInput}
          onChange={(event) => updateFilter(index, { value: event.target.value })}
        />
      );
    };

    return (
      <div className={styles.tools}>
        <div className={styles.toolsRow}>
          <label className={styles.search} htmlFor="sheet-search">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="sheet-search"
              value={view.search}
              placeholder={t('common.search')}
              aria-label={t('common.searchRows')}
              className={styles.searchInput}
              onChange={(event) => onViewChange({ ...view, search: event.target.value })}
            />
          </label>
          <select
            value={view.sort ? view.sort.columnId : ''}
            aria-label={t('common.sortBy')}
            className={styles.toolInput}
            onChange={(event) =>
              onViewChange({
                ...view,
                sort: event.target.value
                  ? {
                      columnId: event.target.value,
                      direction: view.sort ? view.sort.direction : 'asc',
                    }
                  : null,
              })
            }
          >
            <option value="">{t('common.sortNone')}</option>
            {columns.map((column) => (
              <option key={column.id} value={column.id}>
                {t('common.sortColumn', { name: column.name || t('common.untitledColumn') })}
              </option>
            ))}
          </select>
          {view.sort && (
            <button
              type="button"
              aria-label={t('common.toggleSortDirection')}
              className={styles.toolButton}
              onClick={() =>
                onViewChange({
                  ...view,
                  sort: {
                    ...view.sort,
                    direction: view.sort.direction === 'asc' ? 'desc' : 'asc',
                  },
                })
              }
            >
              {view.sort.direction === 'asc' ? '↑' : '↓'}
            </button>
          )}
          <button
            type="button"
            aria-expanded={isFilterOpened}
            className={styles.toolButton}
            onClick={() => (view.filters.length === 0 ? addFilter() : setIsFilterOpened((v) => !v))}
          >
            {view.filters.length > 0
              ? t('common.filterCount', { count: view.filters.length })
              : t('action.filter')}
          </button>
          {canWrite && (
            <>
              <button
                type="button"
                disabled={!canUndo}
                className={styles.toolButton}
                onClick={onUndo}
              >
                {t('action.undo')}
              </button>
              <button
                type="button"
                disabled={!canRedo}
                className={styles.toolButton}
                onClick={onRedo}
              >
                {t('action.redo')}
              </button>
            </>
          )}
          <div className={styles.spacer} />
          {children}
        </div>
        {isFilterOpened && view.filters.length > 0 && (
          <div className={styles.filters}>
            {view.filters.map((filter, index) => {
              const column = columnById[filter.columnId];
              const ops = column ? FILTER_OPS[column.type] : [];

              return (
                // eslint-disable-next-line react/no-array-index-key
                <div key={index} className={styles.filterRow}>
                  <select
                    value={filter.columnId}
                    aria-label={t('common.filterColumn')}
                    className={styles.toolInput}
                    onChange={(event) => {
                      const nextColumn = columnById[event.target.value];

                      updateFilter(index, {
                        columnId: event.target.value,
                        op: FILTER_OPS[nextColumn.type][0],
                        value: '',
                      });
                    }}
                  >
                    {columns.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name || t('common.untitledColumn')}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filter.op}
                    aria-label={t('common.filterOperator')}
                    className={styles.toolInput}
                    onChange={(event) => updateFilter(index, { op: event.target.value })}
                  >
                    {ops.map((op) => (
                      <option key={op} value={op}>
                        {t(`common.filterOp_${op}`)}
                      </option>
                    ))}
                  </select>
                  {renderFilterValue(filter, index)}
                  <button
                    type="button"
                    aria-label={t('action.removeFilter')}
                    className={styles.toolButton}
                    onClick={() => {
                      const filters = view.filters.filter((_, i) => i !== index);

                      onViewChange({ ...view, filters });

                      if (filters.length === 0) {
                        setIsFilterOpened(false);
                      }
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
            <button type="button" className={styles.toolButton} onClick={addFilter}>
              + {t('action.addFilter')}
            </button>
          </div>
        )}
      </div>
    );
  },
);

ViewTools.propTypes = {
  columns: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
  view: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  canWrite: PropTypes.bool.isRequired,
  canUndo: PropTypes.bool.isRequired,
  canRedo: PropTypes.bool.isRequired,
  onViewChange: PropTypes.func.isRequired,
  onUndo: PropTypes.func.isRequired,
  onRedo: PropTypes.func.isRequired,
  children: PropTypes.node,
};

ViewTools.defaultProps = {
  children: null,
};

export default ViewTools;
