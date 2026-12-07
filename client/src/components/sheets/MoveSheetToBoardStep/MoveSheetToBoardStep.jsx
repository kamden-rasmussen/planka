/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';

import styles from './MoveSheetToBoardStep.module.scss';

/*
 * Popup step to file a root sheet under another board of its project (or under none).
 * Usage: `usePopup(MoveSheetToBoardStep)` and pass `sheetId`, like SheetNameStep.
 * The server needs the right to manage the sheet; callers should only offer this for
 * root sheets the current user can manage.
 */
const MoveSheetToBoardStep = React.memo(({ sheetId, onBack, onClose }) => {
  const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
  const selectBoardsForProjectId = useMemo(() => selectors.makeSelectBoardsForProjectId(), []);

  const sheet = useSelector((state) => selectSheetById(state, sheetId));

  const boards = useSelector((state) =>
    sheet ? selectBoardsForProjectId(state, sheet.projectId) : [],
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const currentBoardId = (sheet && sheet.boardId) || null;

  const handleSelect = useCallback(
    (boardId) => {
      if (boardId !== currentBoardId) {
        dispatch(
          entryActions.updateSheet(sheetId, {
            boardId,
          }),
        );
      }

      onClose();
    },
    [sheetId, currentBoardId, onClose, dispatch],
  );

  const options = [{ id: null, name: t('common.generalNoBoard') }, ...boards];

  return (
    <>
      <Popup.Header onBack={onBack}>
        {t('common.moveToBoard', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <div className={styles.list} role="listbox">
          {options.map((option) => (
            <button
              key={option.id || 'none'}
              type="button"
              role="option"
              aria-selected={option.id === currentBoardId}
              className={classNames(
                styles.option,
                option.id === currentBoardId && styles.optionActive,
              )}
              onClick={() => handleSelect(option.id)}
            >
              <span className={styles.optionName}>{option.name}</span>
              {option.id === currentBoardId && <Icon name="check" className={styles.check} />}
            </button>
          ))}
        </div>
      </Popup.Content>
    </>
  );
});

MoveSheetToBoardStep.propTypes = {
  sheetId: PropTypes.string.isRequired,
  onBack: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};

MoveSheetToBoardStep.defaultProps = {
  onBack: undefined,
};

export default MoveSheetToBoardStep;
