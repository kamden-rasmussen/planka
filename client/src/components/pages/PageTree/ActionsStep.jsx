/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon, Menu } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { useSteps } from '../../../hooks';
import ConfirmationStep from '../../common/ConfirmationStep';
import PageNameStep from '../PageNameStep';
import MovePageToBoardStep from '../MovePageToBoardStep';

import styles from './ActionsStep.module.scss';

const StepTypes = {
  RENAME: 'RENAME',
  ADD_SUBPAGE: 'ADD_SUBPAGE',
  DELETE: 'DELETE',
  LEAVE: 'LEAVE',
  MOVE_TO_BOARD: 'MOVE_TO_BOARD',
};

const ActionsStep = React.memo(({ pageId, onChildCreate, onClose }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForPage(), []);

  const selectParentPermissions = useMemo(
    () => selectors.makeSelectCurrentUserPermissionsForPage(),
    [],
  );

  const selectPagePermissions = useMemo(() => selectors.makeSelectPermissionsForPage(), []);

  const page = useSelector((state) => selectPageById(state, pageId));
  const permissions = useSelector((state) => selectPermissions(state, pageId));

  // The grant of the current user on this very page, which they can leave
  const ownPagePermission = useSelector((state) => {
    const currentUserId = selectors.selectCurrentUserId(state);

    return selectPagePermissions(state, pageId).find(
      (pagePermission) =>
        !pagePermission.isInherited &&
        pagePermission.isPersisted &&
        pagePermission.userId === currentUserId,
    );
  });

  // The copy lands next to the original: needs creating there.
  const canDuplicate = useSelector((state) =>
    page.parentId
      ? selectParentPermissions(state, page.parentId).canWrite
      : selectors.selectCanCurrentUserCreateRootPage(state, page.projectId),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const handleRename = useCallback(
    (name) => {
      dispatch(
        entryActions.updatePage(pageId, {
          name,
        }),
      );
    },
    [pageId, dispatch],
  );

  const handleSubpageCreate = useCallback(
    (name) => {
      dispatch(
        entryActions.createPage(page.projectId, {
          name,
          parentId: pageId,
        }),
      );

      if (onChildCreate) {
        onChildCreate();
      }
    },
    [pageId, page.projectId, onChildCreate, dispatch],
  );

  const handleDuplicateClick = useCallback(() => {
    dispatch(entryActions.duplicatePage(pageId));
    onClose();
  }, [pageId, onClose, dispatch]);

  const handleDeleteConfirm = useCallback(() => {
    dispatch(entryActions.deletePage(pageId));
  }, [pageId, dispatch]);

  const handleLeaveConfirm = useCallback(() => {
    if (ownPagePermission) {
      dispatch(entryActions.deletePagePermission(ownPagePermission.id));
    }

    onClose();
  }, [ownPagePermission, onClose, dispatch]);

  const handleLeaveClick = useCallback(() => {
    openStep(StepTypes.LEAVE);
  }, [openStep]);

  const handleRenameClick = useCallback(() => {
    openStep(StepTypes.RENAME);
  }, [openStep]);

  const handleAddSubpageClick = useCallback(() => {
    openStep(StepTypes.ADD_SUBPAGE);
  }, [openStep]);

  const handleMoveToBoardClick = useCallback(() => {
    openStep(StepTypes.MOVE_TO_BOARD);
  }, [openStep]);

  const handleDeleteClick = useCallback(() => {
    openStep(StepTypes.DELETE);
  }, [openStep]);

  if (step) {
    switch (step.type) {
      case StepTypes.RENAME:
        return (
          <PageNameStep
            title="common.renamePage"
            buttonContent="action.save"
            defaultValue={page.name}
            onSubmit={handleRename}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.ADD_SUBPAGE:
        return (
          <PageNameStep
            title="common.addSubpage"
            buttonContent="action.createPage"
            onSubmit={handleSubpageCreate}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.MOVE_TO_BOARD:
        return <MovePageToBoardStep pageId={pageId} onBack={handleBack} onClose={onClose} />;
      case StepTypes.DELETE:
        return (
          <ConfirmationStep
            title="common.deletePage"
            content="common.areYouSureYouWantToDeleteThisPage"
            buttonContent="action.deletePage"
            onConfirm={handleDeleteConfirm}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.LEAVE:
        return (
          <ConfirmationStep
            title="common.leavePage"
            content="common.areYouSureYouWantToLeavePage"
            buttonContent="action.leavePage"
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
        {t('common.pageActions', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <Menu secondary vertical className={styles.menu}>
          {permissions.canWrite && (
            <Menu.Item className={styles.menuItem} onClick={handleRenameClick}>
              <Icon name="pencil" className={styles.menuItemIcon} />
              {t('action.rename')}
            </Menu.Item>
          )}
          {permissions.canWrite && (
            <Menu.Item className={styles.menuItem} onClick={handleAddSubpageClick}>
              <Icon name="plus" className={styles.menuItemIcon} />
              {t('action.addSubpage')}
            </Menu.Item>
          )}
          {canDuplicate && (
            <Menu.Item className={styles.menuItem} onClick={handleDuplicateClick}>
              <Icon name="copy outline" className={styles.menuItemIcon} />
              {t('action.duplicate')}
            </Menu.Item>
          )}
          {!page.parentId && permissions.canManage && (
            <Menu.Item className={styles.menuItem} onClick={handleMoveToBoardClick}>
              <Icon name="columns" className={styles.menuItemIcon} />
              {t('action.moveToBoard')}
            </Menu.Item>
          )}
          {permissions.canDelete && (
            <Menu.Item className={styles.menuItem} onClick={handleDeleteClick}>
              <Icon name="trash alternate outline" className={styles.menuItemIcon} />
              {t('action.deletePage')}
            </Menu.Item>
          )}
          {ownPagePermission && (
            <Menu.Item className={styles.menuItem} onClick={handleLeaveClick}>
              <Icon name="sign out" className={styles.menuItemIcon} />
              {t('action.leavePage')}
            </Menu.Item>
          )}
        </Menu>
      </Popup.Content>
    </>
  );
});

ActionsStep.propTypes = {
  pageId: PropTypes.string.isRequired,
  onChildCreate: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};

ActionsStep.defaultProps = {
  onChildCreate: undefined,
};

export default ActionsStep;
