/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { useSteps } from '../../../hooks';
import { toggleGrantRight } from '../../../utils/page-permissions';
import ConfirmationStep from '../../common/ConfirmationStep';
import UserAvatar from '../../users/UserAvatar';
import AddStep from './AddStep';
import RightsStep from './RightsStep';
import RightsCheckboxes from './RightsCheckboxes';

import styles from './PagePermissionsStep.module.scss';

const StepTypes = {
  ADD: 'ADD',
  SELECT_RIGHTS: 'SELECT_RIGHTS',
  TRANSFER: 'TRANSFER',
  CONFIRM_TRANSFER: 'CONFIRM_TRANSFER',
  REMOVE: 'REMOVE',
  LEAVE: 'LEAVE',
};

/*
 * Shows the owner and the grants of a page (its own, editable, and the ones inherited from its
 * ancestors), adds and removes grants, transfers the ownership and lets the user leave.
 */
const PagePermissionsStep = React.memo(({ pageId, onClose }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectUserById = useMemo(() => selectors.makeSelectUserById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForPage(), []);
  const selectPermissionsForPage = useMemo(() => selectors.makeSelectPermissionsForPage(), []);
  const selectIsManager = useMemo(() => selectors.makeSelectIsCurrentUserManagerForPage(), []);

  const page = useSelector((state) => selectPageById(state, pageId));
  const permissions = useSelector((state) => selectPermissions(state, pageId));
  const pagePermissions = useSelector((state) => selectPermissionsForPage(state, pageId));
  const currentUserId = useSelector(selectors.selectCurrentUserId);

  const ownerUser = useSelector(
    (state) => page && page.ownerUserId && selectUserById(state, page.ownerUserId),
  );

  // Instance admin or project manager
  const isManager = useSelector((state) => selectIsManager(state, pageId));

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const ownPagePermissions = useMemo(
    () => pagePermissions.filter((pagePermission) => !pagePermission.isInherited),
    [pagePermissions],
  );

  const inheritedPagePermissions = useMemo(
    () => pagePermissions.filter((pagePermission) => pagePermission.isInherited),
    [pagePermissions],
  );

  const currentUserPagePermission = ownPagePermissions.find(
    (pagePermission) => pagePermission.userId === currentUserId,
  );

  const { canManage } = permissions;
  const canTransfer = permissions.isOwner || isManager;

  const handleAddClick = useCallback(() => {
    openStep(StepTypes.ADD);
  }, [openStep]);

  const handleTransferClick = useCallback(() => {
    openStep(StepTypes.TRANSFER);
  }, [openStep]);

  const handleLeaveClick = useCallback(() => {
    openStep(StepTypes.LEAVE);
  }, [openStep]);

  const handleUserSelect = useCallback(
    (userId) => {
      openStep(StepTypes.SELECT_RIGHTS, {
        userId,
      });
    },
    [openStep],
  );

  const handleTransferUserSelect = useCallback(
    (userId) => {
      openStep(StepTypes.CONFIRM_TRANSFER, {
        userId,
      });
    },
    [openStep],
  );

  const handleRightsChange = useCallback(
    (pagePermission, key, value) => {
      dispatch(
        entryActions.updatePagePermission(
          pagePermission.id,
          toggleGrantRight(pagePermission, key, value),
        ),
      );
    },
    [dispatch],
  );

  const handleRemoveClick = useCallback(
    (pagePermissionId) => {
      openStep(StepTypes.REMOVE, {
        pagePermissionId,
      });
    },
    [openStep],
  );

  if (!page) {
    return null;
  }

  if (step) {
    switch (step.type) {
      case StepTypes.ADD:
        return (
          <AddStep
            pageId={pageId}
            excludedUserIds={page.ownerUserId ? [page.ownerUserId] : []}
            activeUserIds={ownPagePermissions.map((pagePermission) => pagePermission.userId)}
            onSelect={handleUserSelect}
            onBack={handleBack}
          />
        );
      case StepTypes.SELECT_RIGHTS:
        return (
          <RightsStep
            onSelect={(rights) => {
              dispatch(
                entryActions.createPagePermission(pageId, {
                  ...rights,
                  userId: step.params.userId,
                }),
              );
            }}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.TRANSFER:
        return (
          <AddStep
            pageId={pageId}
            title="common.transferOwnership"
            excludedUserIds={page.ownerUserId ? [page.ownerUserId] : []}
            onSelect={handleTransferUserSelect}
            onBack={handleBack}
          />
        );
      case StepTypes.CONFIRM_TRANSFER:
        return (
          <ConfirmationStep
            title="common.transferOwnership"
            content="common.areYouSureYouWantToTransferPageOwnership"
            buttonContent="action.transferOwnership"
            onConfirm={() => {
              dispatch(
                entryActions.updatePage(pageId, {
                  ownerUserId: step.params.userId,
                }),
              );

              onClose();
            }}
            onBack={handleBack}
          />
        );
      case StepTypes.REMOVE:
        return (
          <ConfirmationStep
            title="common.removeAccess"
            content="common.areYouSureYouWantToRemoveAccessToPage"
            buttonContent="action.removeAccess"
            onConfirm={() => {
              dispatch(entryActions.deletePagePermission(step.params.pagePermissionId));
              handleBack();
            }}
            onBack={handleBack}
          />
        );
      case StepTypes.LEAVE:
        if (currentUserPagePermission) {
          return (
            <ConfirmationStep
              title="common.leavePage"
              content="common.areYouSureYouWantToLeavePage"
              buttonContent="action.leavePage"
              onConfirm={() => {
                dispatch(entryActions.deletePagePermission(currentUserPagePermission.id));
                onClose();
              }}
              onBack={handleBack}
            />
          );
        }

        break;
      default:
    }

    openStep(null);
  }

  return (
    <>
      <Popup.Header>
        {t('common.pagePermissions', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <div className={styles.sectionTitle}>{t('common.owner')}</div>
        <div className={styles.item}>
          <span className={styles.itemUser}>
            {page.ownerUserId && <UserAvatar id={page.ownerUserId} />}
          </span>
          <span className={styles.itemName}>
            {ownerUser ? ownerUser.name : t('common.noOwner')}
          </span>
          {canTransfer && (
            <Button
              basic
              size="mini"
              className={styles.itemButton}
              content={t('action.transferOwnership')}
              onClick={handleTransferClick}
            />
          )}
        </div>
        {ownPagePermissions.length > 0 && (
          <>
            <div className={styles.sectionTitle}>{t('common.sharedWith')}</div>
            <div className={styles.items}>
              {ownPagePermissions.map((pagePermission) => (
                <div key={pagePermission.id} className={styles.grant}>
                  <div className={styles.item}>
                    <span className={styles.itemUser}>
                      <UserAvatar id={pagePermission.userId} />
                    </span>
                    <span className={styles.itemName}>{pagePermission.user.name}</span>
                    {canManage && pagePermission.isPersisted && (
                      <Button
                        basic
                        icon="close"
                        size="mini"
                        title={t('action.removeAccess')}
                        className={styles.itemButton}
                        onClick={() => handleRemoveClick(pagePermission.id)}
                      />
                    )}
                  </div>
                  <div className={styles.rights}>
                    <RightsCheckboxes
                      rights={pagePermission}
                      disabled={!canManage || !pagePermission.isPersisted}
                      onChange={(key, value) => handleRightsChange(pagePermission, key, value)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {inheritedPagePermissions.length > 0 && (
          <>
            <div className={styles.sectionTitle}>{t('common.inheritedFromParentPages')}</div>
            <div className={styles.items}>
              {inheritedPagePermissions.map((pagePermission) => (
                <div key={pagePermission.id} className={styles.grant}>
                  <div className={styles.item}>
                    <span className={styles.itemUser}>
                      <UserAvatar id={pagePermission.userId} />
                    </span>
                    <span className={styles.itemName}>
                      {pagePermission.user.name}
                      <span className={styles.itemPage}>{pagePermission.page.name}</span>
                    </span>
                  </div>
                  <div className={styles.rights}>
                    <RightsCheckboxes disabled rights={pagePermission} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {canManage && (
          <Button
            fluid
            positive
            icon="add user"
            content={t('action.addMember')}
            className={styles.button}
            onClick={handleAddClick}
          />
        )}
        {currentUserPagePermission && currentUserPagePermission.isPersisted && (
          <Button fluid basic className={styles.button} onClick={handleLeaveClick}>
            <Icon name="sign out" />
            {t('action.leavePage')}
          </Button>
        )}
      </Popup.Content>
    </>
  );
});

PagePermissionsStep.propTypes = {
  pageId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default PagePermissionsStep;
