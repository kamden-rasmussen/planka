/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';

import api from '../../../api';
import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { displayValue } from '../../../utils/sheet-doc';

import styles from './SheetGrid.module.scss';

const MAX_TEXT_LENGTH = 65536;

const formatDate = (value, language) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return value;
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString(
    language,
    { month: 'short', day: 'numeric', year: 'numeric' },
  );
};

const getInitials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();

export const CellValue = React.memo(({ column, value, users, language }) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  switch (column.type) {
    case 'number':
      return <span className={styles.number}>{String(value)}</span>;
    case 'date':
      return <span className={styles.number}>{formatDate(value, language)}</span>;
    case 'select': {
      const option = column.options.find((item) => item.id === value);

      return option ? (
        <span className={styles.pill} style={{ background: option.color }}>
          {option.name}
        </span>
      ) : null;
    }
    case 'person': {
      const user = users.find((item) => item.id === value);

      return user ? (
        <span className={styles.person}>
          <span className={styles.personAvatar}>{getInitials(user.name)}</span>
          <span className={styles.text}>{user.name}</span>
        </span>
      ) : null;
    }
    default:
      return <span className={styles.text}>{String(value)}</span>;
  }
});

CellValue.propTypes = {
  column: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  value: PropTypes.any, // eslint-disable-line react/forbid-prop-types
  users: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
  language: PropTypes.string,
};

CellValue.defaultProps = {
  value: null,
  language: undefined,
};

// Searches the people that can be given access to the sheet, to pick one that is not known yet
const PersonEditor = React.memo(({ sheetId, users, value, onCommit, onCancel }) => {
  const store = useStore();
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [search, setSearch] = useState('');

  const matches = useMemo(() => {
    const text = search.trim().toLowerCase();

    return users.filter((user) => !text || user.name.toLowerCase().includes(text)).slice(0, 8);
  }, [users, search]);

  useEffect(() => {
    const text = search.trim();

    if (text.length < 2) {
      return undefined;
    }

    let isCancelled = false;

    const timeout = setTimeout(async () => {
      try {
        const { items } = await api.getSheetShareableUsers(sheetId, text, {
          Authorization: `Bearer ${selectors.selectAccessToken(store.getState())}`,
        });

        if (!isCancelled && items && items.length > 0) {
          dispatch(entryActions.handleSheetShareableUsersFetch(items));
        }
      } catch {
        // The known users are still offered
      }
    }, 250);

    return () => {
      isCancelled = true;
      clearTimeout(timeout);
    };
  }, [search, sheetId, store, dispatch]);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (event.key === 'Enter' && matches[0]) {
      event.preventDefault();
      event.stopPropagation();
      onCommit(matches[0].id, 'down');
    }
  };

  return (
    <div className={styles.popover}>
      <input
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={search}
        placeholder={t('common.searchPeople')}
        aria-label={t('common.searchPeople')}
        className={styles.editorInput}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={onCancel}
      />
      <div className={styles.popoverList} role="listbox">
        {value && (
          <button
            type="button"
            role="option"
            aria-selected={false}
            className={styles.popoverItem}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onCommit(null)}
          >
            {t('common.clear')}
          </button>
        )}
        {matches.map((user) => (
          <button
            key={user.id}
            type="button"
            role="option"
            aria-selected={user.id === value}
            className={styles.popoverItem}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onCommit(user.id)}
          >
            {user.name}
          </button>
        ))}
      </div>
    </div>
  );
});

PersonEditor.propTypes = {
  sheetId: PropTypes.string.isRequired,
  users: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
  value: PropTypes.string,
  onCommit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

PersonEditor.defaultProps = {
  value: null,
};

// The inline editor of the active cell. `onCommit(rawValue, move?)` / `onCancel()`.
export const CellEditor = React.memo(
  ({ sheetId, column, value, users, initialText, onCommit, onCancel }) => {
    const [t] = useTranslation();

    const inputRef = useRef(null);
    const isDoneRef = useRef(false);

    const [draft, setDraft] = useState(() => {
      if (initialText !== null) {
        return initialText;
      }

      return value === null || value === undefined ? '' : displayValue(column, value, { users });
    });

    const finish = useCallback(
      (raw, move) => {
        if (isDoneRef.current) {
          return;
        }

        isDoneRef.current = true;
        onCommit(raw, move);
      },
      [onCommit],
    );

    const cancel = useCallback(() => {
      if (isDoneRef.current) {
        return;
      }

      isDoneRef.current = true;
      onCancel();
    }, [onCancel]);

    useEffect(() => {
      if (inputRef.current) {
        inputRef.current.focus();

        if (initialText === null && inputRef.current.select) {
          inputRef.current.select();
        }
      }
    }, [initialText]);

    if (column.type === 'person') {
      return (
        <PersonEditor
          sheetId={sheetId}
          users={users}
          value={value}
          onCommit={finish}
          onCancel={cancel}
        />
      );
    }

    if (column.type === 'select') {
      return (
        <select
          ref={inputRef}
          value={value || ''}
          aria-label={column.name}
          className={styles.editorInput}
          onChange={(event) => finish(event.target.value || null)}
          onBlur={cancel}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              cancel();
            }
          }}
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

    const handleKeyDown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        finish(draft, event.shiftKey ? 'up' : 'down');
      } else if (event.key === 'Tab') {
        event.preventDefault();
        event.stopPropagation();
        finish(draft, event.shiftKey ? 'left' : 'right');
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };

    let type = 'text';
    let inputMode;

    if (column.type === 'date') {
      type = 'date';
    } else if (column.type === 'number') {
      inputMode = 'decimal';
    }

    return (
      <input
        ref={inputRef}
        type={type}
        inputMode={inputMode}
        value={draft}
        maxLength={MAX_TEXT_LENGTH}
        aria-label={column.name}
        className={styles.editorInput}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => finish(draft)}
      />
    );
  },
);

CellEditor.propTypes = {
  sheetId: PropTypes.string.isRequired,
  column: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  value: PropTypes.any, // eslint-disable-line react/forbid-prop-types
  users: PropTypes.array.isRequired, // eslint-disable-line react/forbid-prop-types
  initialText: PropTypes.string,
  onCommit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

CellEditor.defaultProps = {
  value: null,
  initialText: null,
};
