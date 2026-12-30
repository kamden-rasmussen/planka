/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';

import { usePopup } from '../../../lib/popup';
import {
  getNewTabName,
  getNextTabPosition,
  getMovedTabIds,
  getTabMovePosition,
} from '../../../utils/tabs';
import ActionsStep from './ActionsStep';

import styles from './TabBar.module.scss';

const MAX_NAME_LENGTH = 60;

const RenameField = React.memo(({ defaultValue, onSubmit, onCancel }) => {
  const [value, setValue] = useState(defaultValue);
  const isDoneRef = useRef(false);

  const handleRef = useCallback((element) => {
    if (element) {
      element.focus();
      element.select();
    }
  }, []);

  const submit = useCallback(() => {
    if (isDoneRef.current) {
      return;
    }

    isDoneRef.current = true;
    onSubmit(value.trim());
  }, [value, onSubmit]);

  const handleKeyDown = useCallback(
    (event) => {
      event.stopPropagation();

      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      } else if (event.key === 'Escape') {
        isDoneRef.current = true;
        onCancel();
      }
    },
    [submit, onCancel],
  );

  return (
    <input
      ref={handleRef}
      value={value}
      maxLength={MAX_NAME_LENGTH}
      className={styles.renameField}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={submit}
    />
  );
});

RenameField.propTypes = {
  defaultValue: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

/*
 * The tab bar of a page (at the top) or of a sheet (at the bottom). `tabs` is the item itself
 * first, then its tabs ([{ id, name, position, isOwner, isPersisted }]). A page with a single tab
 * shows no bar, only an "Add tab" button to writers.
 */
const TabBar = React.memo(
  ({
    tabs,
    activeId,
    variant,
    canEdit,
    getPath,
    ownerDefaultName,
    makeNewTabName,
    deleteContent,
    onSelect,
    onAdd,
    onRename,
    onMove,
    onReorder,
    onDelete,
    isButtonTabs,
  }) => {
    const [t] = useTranslation();
    const [renamingId, setRenamingId] = useState(null);

    // A new tab starts in rename mode once it is open: the tabs there were before adding it
    const tabIdsBeforeAddRef = useRef(null);
    const listRef = useRef(null);

    const ActionsPopup = usePopup(ActionsStep);

    const getLabel = useCallback(
      (tab) => (tab.isOwner ? tab.name || ownerDefaultName : tab.name),
      [ownerDefaultName],
    );

    useEffect(() => {
      const activeTab = tabs.find((tab) => tab.id === activeId);

      if (
        tabIdsBeforeAddRef.current &&
        activeTab &&
        !tabIdsBeforeAddRef.current.has(activeTab.id) &&
        activeTab.isPersisted
      ) {
        tabIdsBeforeAddRef.current = null;
        setRenamingId(activeId);
      }

      if (listRef.current) {
        const element = listRef.current.querySelector(`[data-tab-id="${activeId}"]`);

        if (element && element.scrollIntoView) {
          element.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
          });
        }
      }
    }, [tabs, activeId]);

    const handleAddClick = useCallback(() => {
      tabIdsBeforeAddRef.current = new Set(tabs.map((tab) => tab.id));

      onAdd({
        name: getNewTabName(
          tabs.map((tab) => ({ name: getLabel(tab) })),
          makeNewTabName,
        ),
        position: getNextTabPosition(tabs),
      });
    }, [tabs, getLabel, makeNewTabName, onAdd]);

    const handleRenameSubmit = useCallback(
      (tab, name) => {
        setRenamingId(null);

        if (tab.isOwner) {
          // Empty resets the first tab to its default label
          if ((name || null) !== (tab.name || null)) {
            onRename(tab, name || null);
          }
        } else if (name && name !== tab.name) {
          onRename(tab, name);
        }
      },
      [onRename],
    );

    const handleRenameCancel = useCallback(() => {
      setRenamingId(null);
    }, []);

    const handleMove = useCallback(
      (index, direction) => {
        if (onReorder) {
          const ids = getMovedTabIds(tabs, index, direction);

          if (ids) {
            onReorder(ids);
          }

          return;
        }

        const position = getTabMovePosition(tabs, index, direction);

        if (position !== null) {
          onMove(tabs[index], position);
        }
      },
      [tabs, onMove, onReorder],
    );

    const handleKeyDown = useCallback(
      (event) => {
        if (renamingId) {
          return;
        }

        const index = tabs.findIndex((tab) => tab.id === activeId);

        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const nextTab = tabs[index + (event.key === 'ArrowLeft' ? -1 : 1)];

          if (nextTab) {
            event.preventDefault();
            onSelect(nextTab.id);
          }
        } else if (event.key === 'F2' && canEdit && index !== -1) {
          event.preventDefault();
          setRenamingId(activeId);
        }
      },
      [tabs, activeId, canEdit, renamingId, onSelect],
    );

    if (tabs.length < 2) {
      if (!canEdit) {
        return null;
      }

      if (variant === 'page') {
        return (
          <div className={styles.addOnly}>
            <button type="button" className={styles.ghostButton} onClick={handleAddClick}>
              <Icon name="plus" className={styles.ghostIcon} />
              {t('action.addTab')}
            </button>
          </div>
        );
      }
    }

    const addButton = canEdit && (
      <button
        type="button"
        title={t('action.addTab')}
        aria-label={t('action.addTab')}
        className={styles.addButton}
        onClick={handleAddClick}
      >
        <Icon fitted name="plus" />
      </button>
    );

    return (
      <div className={classNames(styles.wrapper, styles[variant])}>
        {variant === 'sheet' && addButton}
        <div
          ref={listRef}
          role="tablist"
          tabIndex={-1}
          className={styles.list}
          onKeyDown={handleKeyDown}
        >
          {tabs.map((tab, index) => {
            const isActive = tab.id === activeId;
            const label = getLabel(tab);

            if (renamingId === tab.id) {
              return (
                <div
                  key={tab.id}
                  data-tab-id={tab.id}
                  className={classNames(styles.tab, styles.tabActive)}
                >
                  <RenameField
                    defaultValue={label}
                    onSubmit={(name) => handleRenameSubmit(tab, name)}
                    onCancel={handleRenameCancel}
                  />
                </div>
              );
            }

            return (
              <div
                key={tab.id}
                data-tab-id={tab.id}
                className={classNames(styles.tab, isActive && styles.tabActive)}
              >
                {tab.isPersisted && isButtonTabs && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={styles.tabButton}
                    onClick={() => onSelect(tab.id)}
                  >
                    {label}
                  </button>
                )}
                {tab.isPersisted && !isButtonTabs && (
                  <Link
                    to={getPath(tab.id)}
                    role="tab"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    title={label}
                    className={styles.tabButton}
                    onDoubleClick={canEdit ? () => setRenamingId(tab.id) : undefined}
                  >
                    {label}
                  </Link>
                )}
                {!tab.isPersisted && (
                  <span role="tab" aria-selected={isActive} className={styles.tabButton}>
                    {label}
                  </span>
                )}
                {canEdit && isActive && tab.isPersisted && (
                  <ActionsPopup
                    isOwner={tab.isOwner}
                    withMove={!!onReorder || !tab.isOwner}
                    canMoveLeft={index > (onReorder ? 0 : 1)}
                    canMoveRight={index < tabs.length - 1}
                    deleteContent={deleteContent}
                    onRename={() => setRenamingId(tab.id)}
                    onMove={(direction) => handleMove(index, direction)}
                    onDelete={() => onDelete(tab)}
                  >
                    <button
                      type="button"
                      aria-label={t('common.tabActions')}
                      className={styles.menuButton}
                    >
                      <Icon fitted name="chevron down" />
                    </button>
                  </ActionsPopup>
                )}
              </div>
            );
          })}
        </div>
        {variant === 'page' && addButton}
      </div>
    );
  },
);

TabBar.propTypes = {
  tabs: PropTypes.arrayOf(PropTypes.object).isRequired, // eslint-disable-line react/forbid-prop-types
  activeId: PropTypes.string.isRequired,
  variant: PropTypes.oneOf(['page', 'sheet']).isRequired,
  canEdit: PropTypes.bool.isRequired,
  getPath: PropTypes.func.isRequired,
  ownerDefaultName: PropTypes.string.isRequired,
  makeNewTabName: PropTypes.func.isRequired,
  deleteContent: PropTypes.string.isRequired,
  onSelect: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
  onRename: PropTypes.func.isRequired,
  onMove: PropTypes.func,
  // Given, every tab can move, the item's own included: called with all the ids in the new order
  onReorder: PropTypes.func,
  onDelete: PropTypes.func.isRequired,
  isButtonTabs: PropTypes.bool, // the embedded page: switching tabs is not navigation
};

TabBar.defaultProps = {
  isButtonTabs: false,
  onMove: undefined,
  onReorder: undefined,
};

export default TabBar;
