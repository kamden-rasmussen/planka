/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import { useSteps } from '../../../hooks';
import { PageMembershipRoleIcons } from '../../../constants/Icons';
import AddStep from './AddStep';
import ActionsStep from './ActionsStep';
import UserAvatar from '../../users/UserAvatar';

import styles from './PageMembershipsStep.module.scss';

const StepTypes = {
  ADD: 'ADD',
  ACTIONS: 'ACTIONS',
};

// Members always belong to the root page; for a sub-page this manages the root's members.
const PageMembershipsStep = React.memo(({ pageId, onClose }) => {
  const selectMembershipsForPage = useMemo(() => selectors.makeSelectMembershipsForPage(), []);

  const rootPageId = useSelector((state) => selectors.selectRootPageIdForPage(state, pageId));
  const pageMemberships = useSelector((state) => selectMembershipsForPage(state, pageId));

  const [t] = useTranslation();
  const [step, openStep, handleBack] = useSteps();

  const handleAddClick = useCallback(() => {
    openStep(StepTypes.ADD);
  }, [openStep]);

  const handleItemClick = useCallback(
    (pageMembershipId) => {
      openStep(StepTypes.ACTIONS, {
        pageMembershipId,
      });
    },
    [openStep],
  );

  if (step) {
    switch (step.type) {
      case StepTypes.ADD:
        return (
          <AddStep
            pageId={rootPageId}
            currentUserIds={pageMemberships.map((pageMembership) => pageMembership.userId)}
            onBack={handleBack}
            onClose={onClose}
          />
        );
      case StepTypes.ACTIONS:
        if (
          pageMemberships.some(
            (pageMembership) => pageMembership.id === step.params.pageMembershipId,
          )
        ) {
          return (
            <ActionsStep
              pageMembershipId={step.params.pageMembershipId}
              onBack={handleBack}
              onClose={onClose}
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
        {t('common.pageMembers', {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        {pageMemberships.length > 0 && (
          <div className={styles.items}>
            {pageMemberships.map((pageMembership) => (
              <button
                key={pageMembership.id}
                type="button"
                disabled={!pageMembership.isPersisted}
                className={styles.item}
                onClick={() => handleItemClick(pageMembership.id)}
              >
                <span className={styles.itemUser}>
                  <UserAvatar id={pageMembership.userId} />
                </span>
                <span className={styles.itemName}>{pageMembership.user.name}</span>
                <span className={styles.itemRole} title={t(`common.${pageMembership.role}`)}>
                  <Icon name={PageMembershipRoleIcons[pageMembership.role]} />
                </span>
              </button>
            ))}
          </div>
        )}
        <Button
          fluid
          positive
          icon="add user"
          content={t('action.addMember')}
          onClick={handleAddClick}
        />
      </Popup.Content>
    </>
  );
});

PageMembershipsStep.propTypes = {
  pageId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default PageMembershipsStep;
