/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon, Menu } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { useSteps } from '../../../hooks';
import { downloadSheetCsv } from '../../../utils/sheet-export';
import ConfirmationStep from '../../common/ConfirmationStep';
import PageNameStep from '../../pages/PageNameStep';
import MoveSheetToBoardStep from '../MoveSheetToBoardStep';

import styles from './ActionsStep.module.scss';

const StepTypes = {
  RENAME: 'RENAME',
  DELETE: 'DELETE',
  LEAVE: 'LEAVE',
  MOVE_TO_BOARD: 'MOVE_TO_BOARD',
};

const ActionsStep = React.memo(({ sheetId, onClose }) => {
  const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForSheet(), []);
  const selectGrants = useMemo(() => selectors.makeSelectPermissionsForSheet(), []);

  const sheet = useSelector((state) => selectSheetById(state, sheetId));
  const permissions = useSelector((state) => selectPermissions(state, sheetId));

  const ownSheetPermission = useSelector((state) => {
    const currentUserId = selectors.selectCurrentUserId(state);

    return selectGrants(state, sheetId).find(
      (grant) => grant.isPersisted && grant.userId === currentUserId,
    );
  });

  // The copy is filed like the original: needs the right to create there
  const canDuplicate = useSelector((state) =>
    selectors.selectCanCurrentUserCreateSheet(state, sheet.projectId),
  );

  const store = useStore();
  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const handleRename = useCallback(
    (name) => {
      dispatch(entryActions.updateSheet(sheetId, { name }));
    },
    [sheetId, dispatch],
  );

  const handleDuplicateClick = useCallback(() => {
    dispatch(entryActions.duplicateSheet(sheetId, { includeRows: true }));
    onClose();
  }, [sheetId, onClose, dispatch]);

  const handleExportClick = useCallback(() => {
    downloadSheetCsv(
      sheetId,
      selectors.selectAccessToken(store.getState()),
      sheet.name || 'sheet',
    ).catch(() => {});

    onClose();
  }, [sheetId, sheet.name, store, onClose]);

  const handleDeleteConfirm = useCallback(() => {
    dispatch(entryActions.deleteSheet(sheetId));
  }, [sheetId, dispatch]);

  const handleLeaveConfirm = useCallback(() => {
    if (ownSheetPermission) {
      dispatch(entryActions.deleteSheetPermission(ownSheetPermission.id));
    }

    onClose();
  }, [ownSheetPermission, onClose, dispatch]);

  if (step) {
    switch (step.type) {
      case StepTypes.RENAME:
        return (
          <PageNameStep
            title="common.renameSheet"
            buttonContent="action.save"
            defaultValue={sheet.name}
            onSubmit={handleRename}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.MOVE_TO_BOARD:
        return <MoveSheetToBoardStep sheetId={sheetId} onBack={handleBack} onClose={onClose} />;
      case StepTypes.DELETE:
        return (
          <ConfirmationStep
            title="common.deleteSheet"
            content="common.areYouSureYouWantToDeleteThisSheet"
            buttonContent="action.deleteSheet"
            onConfirm={handleDeleteConfirm}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.LEAVE:
        return (
          <ConfirmationStep
            title="common.leaveSheet"
            content="common.areYouSureYouWantToLeaveSheet"
            buttonContent="action.leaveSheet"
            onConfirm={handleLeaveConfirm}
            onBack={handleBack}
          />
        );
      default:
    }

    openStep(null);
  }

  return (
    <>
      <Popup.Header>
        {t('common.sheetActions', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <Menu secondary vertical className={styles.menu}>
          {permissions.canWrite && (
            <Menu.Item className={styles.menuItem} onClick={() => openStep(StepTypes.RENAME)}>
              <Icon name="pencil" className={styles.menuItemIcon} />
              {t('action.rename')}
            </Menu.Item>
          )}
          {permissions.canManage && (
            <Menu.Item
              className={styles.menuItem}
              onClick={() => openStep(StepTypes.MOVE_TO_BOARD)}
            >
              <Icon name="columns" className={styles.menuItemIcon} />
              {t('action.moveToBoard')}
            </Menu.Item>
          )}
          {canDuplicate && (
            <Menu.Item className={styles.menuItem} onClick={handleDuplicateClick}>
              <Icon name="copy outline" className={styles.menuItemIcon} />
              {t('action.duplicate')}
            </Menu.Item>
          )}
          {permissions.canRead && (
            <Menu.Item className={styles.menuItem} onClick={handleExportClick}>
              <Icon name="download" className={styles.menuItemIcon} />
              {t('action.exportCsv')}
            </Menu.Item>
          )}
          {permissions.canDelete && (
            <Menu.Item className={styles.menuItem} onClick={() => openStep(StepTypes.DELETE)}>
              <Icon name="trash alternate outline" className={styles.menuItemIcon} />
              {t('action.deleteSheet')}
            </Menu.Item>
          )}
          {ownSheetPermission && (
            <Menu.Item className={styles.menuItem} onClick={() => openStep(StepTypes.LEAVE)}>
              <Icon name="sign out" className={styles.menuItemIcon} />
              {t('action.leaveSheet')}
            </Menu.Item>
          )}
        </Menu>
      </Popup.Content>
    </>
  );
});

ActionsStep.propTypes = {
  sheetId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ActionsStep;
