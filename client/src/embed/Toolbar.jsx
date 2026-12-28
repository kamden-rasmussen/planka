/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import styles from './Embed.module.scss';

const icon = (path) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden>
    <path d={path} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ICONS = {
  undo: icon('M7 5 3 9l4 4M3 9h9a5 5 0 0 1 0 10h-2'),
  redo: icon('m13 5 4 4-4 4M17 9H8a5 5 0 0 0 0 10h2'),
  bold: <b>B</b>,
  italic: <i>I</i>,
  heading: <b>H</b>,
  bulletList: icon('M8 5h9M8 10h9M8 15h9M3.5 5h.1M3.5 10h.1M3.5 15h.1'),
  orderedList: icon('M9 5h8M9 10h8M9 15h8M3 4l1.5-1v4M3 13h2.500L3 17h2.5'),
  sinkListItem: icon('M10 5h7M10 10h7M10 15h7M3 7l3 3-3 3'),
  liftListItem: icon('M10 5h7M10 10h7M10 15h7M6 7l-3 3 3 3'),
  card: icon('M3 5h14v10H3zM6 9h8M6 12h4'),
  board: icon('M3 3h14v14H3zM8 3v14M13 3v14'),
  comment: icon('M3 4h14v10H9l-4 3v-3H3z'),
  expandAll: icon('m5 4 5 5 5-5M5 11l5 5 5-5'),
  collapseAll: icon('m5 9 5-5 5 5M5 16l5-5 5 5'),
  hideKeyboard: icon('M2 3h16v10H2zM5 6h.1M10 6h.1M15 6h.1M7 10h6M7 16l3 2 3-2'),
};

const EDIT_ACTIONS = [
  'undo',
  'redo',
  'bold',
  'italic',
  'heading',
  'bulletList',
  'orderedList',
  'sinkListItem',
  'liftListItem',
];

// Keeps the focus (and the keyboard) in the editor
const keepFocus = (event) => {
  event.preventDefault();
};

const Button = React.memo(({ name, label, isActive, isDisabled, onPress }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={isActive}
    title={label}
    disabled={isDisabled}
    data-testid={`embed-tool-${name}`}
    className={classNames(styles.tool, isActive && styles.toolActive)}
    onMouseDown={keepFocus}
    onClick={() => onPress(name)}
  >
    {ICONS[name]}
  </button>
));

Button.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  isActive: PropTypes.bool,
  isDisabled: PropTypes.bool,
  onPress: PropTypes.func.isRequired,
};

Button.defaultProps = {
  isActive: undefined,
  isDisabled: false,
};

// The toolbar above the keyboard. `getSession` returns the session of the shown editor.
const Toolbar = React.memo(
  ({ getSession, canWrite, canComment, hasSections, onComment, onExpandAll, onCollapseAll }) => {
    const [t] = useTranslation();
    const [state, setState] = useState({});

    const refresh = useCallback(() => {
      const session = getSession();

      if (session && session.getView()) {
        setState(session.getToolbarState());
      }
    }, [getSession]);

    useEffect(() => {
      if (!canWrite) {
        return undefined;
      }

      let frame = null;

      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(refresh);
      };

      schedule();
      document.addEventListener('selectionchange', schedule);
      document.addEventListener('input', schedule);

      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener('selectionchange', schedule);
        document.removeEventListener('input', schedule);
      };
    }, [canWrite, refresh]);

    const handleAction = useCallback(
      (name) => {
        const session = getSession();

        if (session) {
          session.runAction(name);
          requestAnimationFrame(refresh);
        }
      },
      [getSession, refresh],
    );

    const handleReference = useCallback(
      (type) => {
        const session = getSession();

        if (session) {
          session.openReference(type);
        }
      },
      [getSession],
    );

    const handleHideKeyboard = useCallback(() => {
      if (document.activeElement) {
        document.activeElement.blur();
      }
    }, []);

    if (!canWrite && !canComment && !hasSections) {
      return null;
    }

    return (
      <div className={styles.toolbar} role="toolbar" aria-label={t('common.embedFormatting')}>
        <div className={styles.tools}>
          {canWrite &&
            EDIT_ACTIONS.map((name) => (
              <Button
                key={name}
                name={name}
                label={t(`common.embedTool_${name}`)}
                isActive={state[name] && state[name].isActive}
                isDisabled={state[name] && !state[name].isEnabled}
                onPress={handleAction}
              />
            ))}
          {canWrite && (
            <>
              <Button name="card" label={t('common.embedTool_card')} onPress={handleReference} />
              <Button name="board" label={t('common.embedTool_board')} onPress={handleReference} />
            </>
          )}
          {canComment && (
            <Button name="comment" label={t('common.embedTool_comment')} onPress={onComment} />
          )}
          {hasSections && (
            <>
              <Button name="expandAll" label={t('action.expandAll')} onPress={onExpandAll} />
              <Button name="collapseAll" label={t('action.collapseAll')} onPress={onCollapseAll} />
            </>
          )}
        </div>
        {canWrite && (
          <Button
            name="hideKeyboard"
            label={t('common.embedTool_hideKeyboard')}
            onPress={handleHideKeyboard}
          />
        )}
      </div>
    );
  },
);

Toolbar.propTypes = {
  getSession: PropTypes.func.isRequired,
  canWrite: PropTypes.bool.isRequired,
  canComment: PropTypes.bool.isRequired,
  hasSections: PropTypes.bool.isRequired,
  onComment: PropTypes.func.isRequired,
  onExpandAll: PropTypes.func.isRequired,
  onCollapseAll: PropTypes.func.isRequired,
};

export default Toolbar;
