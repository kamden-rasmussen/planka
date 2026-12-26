/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Icon } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import { useSteps } from '../../../hooks';
import { toggleGrantRight } from '../../../utils/object-permissions';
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
 * Shows the owner and the grants of a shareable object (a page, a sheet, ...): its own grants
 * (editable), and the ones inherited from its ancestors (when the type has any), adds and removes
 * grants, transfers the ownership and lets the user leave.
 *
 * `adapter` plugs the object type in:
 *   useData(objectId) -> { object, permissions: { canManage, isOwner }, grants, isManager,
 *       boardAccess } (`boardAccess`, optional: { boardName, isOn, members: [{ id, name }] })
 *   setBoardAccess(objectId, isOn) -> action (with `boardAccess`)
 *       `object` has `ownerUserId`; each grant is { id, userId, user: { name }, isPersisted,
 *       isInherited, canRead, canComment, canWrite, canDelete, isAdmin }
 *   withComment -> whether the type has the comment right (optional)
 *   getInheritedLabel(grant) -> the name of the ancestor an inherited grant comes from (optional)
 *   createGrant(objectId, { userId, canRead, canComment, canWrite, canDelete, isAdmin }) -> action
 *   updateGrant(grantId, rights) -> action
 *   deleteGrant(grantId) -> action
 *   transferOwnership(objectId, userId) -> action
 *   searchShareableUsers(objectId, search, headers) -> Promise<{ items }>
 *   handleShareableUsersFetch(items) -> action
 *   labels: i18n keys { title, confirmTransfer, confirmRemove, leaveTitle, leaveContent,
 *     leaveButton, inherited }
 */
// What the board setting means right now, for the line under its switch
const getBoardAccessText = (boardAccess, t) => {
  if (!boardAccess.isOn) {
    return t('common.boardMembersOnlyBySharing');
  }

  if (boardAccess.members.length === 0) {
    return t('common.boardHasNoMembers');
  }

  return t('common.boardMembersGetReadWrite', {
    names: boardAccess.members.map((member) => member.name).join(', '),
  });
};

const ObjectPermissionsStep = React.memo(({ objectId, adapter, onClose }) => {
  const selectUserById = useMemo(() => selectors.makeSelectUserById(), []);

  const { object, permissions, grants, isManager, boardAccess } = adapter.useData(objectId);
  const currentUserId = useSelector(selectors.selectCurrentUserId);

  const ownerUser = useSelector(
    (state) => object && object.ownerUserId && selectUserById(state, object.ownerUserId),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const { labels } = adapter;

  const ownPagePermissions = useMemo(() => grants.filter((grant) => !grant.isInherited), [grants]);

  const inheritedPagePermissions = useMemo(
    () => grants.filter((grant) => grant.isInherited),
    [grants],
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
        adapter.updateGrant(pagePermission.id, toggleGrantRight(pagePermission, key, value)),
      );
    },
    [adapter, dispatch],
  );

  const handleRemoveClick = useCallback(
    (pagePermissionId) => {
      openStep(StepTypes.REMOVE, {
        pagePermissionId,
      });
    },
    [openStep],
  );

  if (!object) {
    return null;
  }

  if (step) {
    switch (step.type) {
      case StepTypes.ADD:
        return (
          <AddStep
            objectId={objectId}
            adapter={adapter}
            excludedUserIds={object.ownerUserId ? [object.ownerUserId] : []}
            activeUserIds={ownPagePermissions.map((pagePermission) => pagePermission.userId)}
            onSelect={handleUserSelect}
            onBack={handleBack}
          />
        );
      case StepTypes.SELECT_RIGHTS:
        return (
          <RightsStep
            hint={labels.rightsHint}
            withComment={!!adapter.withComment}
            onSelect={(rights) => {
              dispatch(
                adapter.createGrant(objectId, {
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
            objectId={objectId}
            adapter={adapter}
            title="common.transferOwnership"
            excludedUserIds={object.ownerUserId ? [object.ownerUserId] : []}
            onSelect={handleTransferUserSelect}
            onBack={handleBack}
          />
        );
      case StepTypes.CONFIRM_TRANSFER:
        return (
          <ConfirmationStep
            title="common.transferOwnership"
            content={labels.confirmTransfer}
            buttonContent="action.transferOwnership"
            onConfirm={() => {
              dispatch(adapter.transferOwnership(objectId, step.params.userId));

              onClose();
            }}
            onBack={handleBack}
          />
        );
      case StepTypes.REMOVE:
        return (
          <ConfirmationStep
            title="common.removeAccess"
            content={labels.confirmRemove}
            buttonContent="action.removeAccess"
            onConfirm={() => {
              dispatch(adapter.deleteGrant(step.params.pagePermissionId));
              handleBack();
            }}
            onBack={handleBack}
          />
        );
      case StepTypes.LEAVE:
        if (currentUserPagePermission) {
          return (
            <ConfirmationStep
              title={labels.leaveTitle}
              content={labels.leaveContent}
              buttonContent={labels.leaveButton}
              onConfirm={() => {
                dispatch(adapter.deleteGrant(currentUserPagePermission.id));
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
        {t(labels.title, {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <div className={styles.sectionTitle}>{t('common.owner')}</div>
        <div className={styles.item}>
          <span className={styles.itemUser}>
            {object.ownerUserId && <UserAvatar id={object.ownerUserId} />}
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
        {boardAccess && (
          <>
            <div className={styles.sectionTitle}>{t('common.boardAccess')}</div>
            <Checkbox
              toggle
              checked={boardAccess.isOn}
              disabled={!canManage}
              label={t('common.everyoneOnBoardCanEdit', { board: boardAccess.boardName })}
              className={styles.boardToggle}
              onChange={(_, { checked }) => dispatch(adapter.setBoardAccess(objectId, checked))}
            />
            <div className={styles.boardMembers}>{getBoardAccessText(boardAccess, t)}</div>
          </>
        )}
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
                      withComment={!!adapter.withComment}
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
            <div className={styles.sectionTitle}>{t(labels.inherited)}</div>
            <div className={styles.items}>
              {inheritedPagePermissions.map((pagePermission) => (
                <div key={pagePermission.id} className={styles.grant}>
                  <div className={styles.item}>
                    <span className={styles.itemUser}>
                      <UserAvatar id={pagePermission.userId} />
                    </span>
                    <span className={styles.itemName}>
                      {pagePermission.user.name}
                      <span className={styles.itemPage}>
                        {adapter.getInheritedLabel(pagePermission)}
                      </span>
                    </span>
                  </div>
                  <div className={styles.rights}>
                    <RightsCheckboxes
                      disabled
                      withComment={!!adapter.withComment}
                      rights={pagePermission}
                    />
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
            {t(labels.leaveButton)}
          </Button>
        )}
      </Popup.Content>
    </>
  );
});

ObjectPermissionsStep.propTypes = {
  objectId: PropTypes.string.isRequired,
  adapter: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
  onClose: PropTypes.func.isRequired,
};

export default ObjectPermissionsStep;
