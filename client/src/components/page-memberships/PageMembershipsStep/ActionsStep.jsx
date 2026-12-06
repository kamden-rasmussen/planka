/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { useSteps } from '../../../hooks';
import SelectPermissionsStep from './SelectPermissionsStep';
import ConfirmationStep from '../../common/ConfirmationStep';
import UserAvatar from '../../users/UserAvatar';

import styles from './ActionsStep.module.scss';

const StepTypes = {
  EDIT_PERMISSIONS: 'EDIT_PERMISSIONS',
  DELETE: 'DELETE',
};

const ActionsStep = React.memo(({ pageMembershipId, onBack, onClose }) => {
  const selectPageMembershipById = useMemo(() => selectors.makeSelectPageMembershipById(), []);
  const selectUserById = useMemo(() => selectors.makeSelectUserById(), []);

  const pageMembership = useSelector((state) => selectPageMembershipById(state, pageMembershipId));
  const user = useSelector((state) => selectUserById(state, pageMembership.userId));

  const isCurrentUser = useSelector(
    (state) => pageMembership.userId === selectors.selectCurrentUserId(state),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const handleRoleSelect = useCallback(
    (data) => {
      dispatch(entryActions.updatePageMembership(pageMembershipId, data));
    },
    [pageMembershipId, dispatch],
  );

  const handleDeleteConfirm = useCallback(() => {
    dispatch(entryActions.deletePageMembership(pageMembershipId));
    onClose();
  }, [pageMembershipId, onClose, dispatch]);

  const handleEditPermissionsClick = useCallback(() => {
    openStep(StepTypes.EDIT_PERMISSIONS);
  }, [openStep]);

  const handleDeleteClick = useCallback(() => {
    openStep(StepTypes.DELETE);
  }, [openStep]);

  if (step) {
    switch (step.type) {
      case StepTypes.EDIT_PERMISSIONS:
        return (
          <SelectPermissionsStep
            defaultRole={pageMembership.role}
            title="common.editPermissions"
            buttonContent="action.save"
            onSelect={handleRoleSelect}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.DELETE:
        return (
          <ConfirmationStep
            title="common.removeMember"
            content="common.areYouSureYouWantToRemoveThisMemberFromPage"
            buttonContent="action.removeMember"
            onConfirm={handleDeleteConfirm}
            onBack={handleBack}
          />
        );
      default:
    }

    openStep(null);
  }

  return (
    <>
      <Popup.Header onBack={onBack}>
        {t('common.memberActions', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <div className={styles.userWrapper}>
          <span className={styles.user}>
            <UserAvatar id={pageMembership.userId} size="large" />
          </span>
          <span className={styles.content}>
            <div className={styles.name}>{user ? user.name : ''}</div>
            {user && user.username && <div className={styles.username}>@{user.username}</div>}
          </span>
        </div>
        <Button
          fluid
          content={t('action.editPermissions')}
          className={styles.button}
          onClick={handleEditPermissionsClick}
        />
        <Button
          fluid
          content={t(isCurrentUser ? 'action.removeMember' : 'action.removeFromPage')}
          className={styles.button}
          onClick={handleDeleteClick}
        />
      </Popup.Content>
    </>
  );
});

ActionsStep.propTypes = {
  pageMembershipId: PropTypes.string.isRequired,
  onBack: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ActionsStep;
