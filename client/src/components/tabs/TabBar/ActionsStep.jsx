/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Icon, Menu } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import { useSteps } from '../../../hooks';
import ConfirmationStep from '../../common/ConfirmationStep';

import styles from './ActionsStep.module.scss';

const StepTypes = {
  DELETE: 'DELETE',
};

// The first tab (the item itself) can only be renamed
const ActionsStep = React.memo(
  ({
    isOwner,
    withMove,
    canMoveLeft,
    canMoveRight,
    deleteContent,
    onRename,
    onMove,
    onDelete,
    onClose,
  }) => {
    const [t] = useTranslation();
    const [step, openStep, handleBack] = useSteps();

    const handleRenameClick = useCallback(() => {
      onRename();
      onClose();
    }, [onRename, onClose]);

    const handleMoveLeftClick = useCallback(() => {
      onMove(-1);
      onClose();
    }, [onMove, onClose]);

    const handleMoveRightClick = useCallback(() => {
      onMove(1);
      onClose();
    }, [onMove, onClose]);

    const handleDeleteClick = useCallback(() => {
      openStep(StepTypes.DELETE);
    }, [openStep]);

    if (step && step.type === StepTypes.DELETE) {
      return (
        <ConfirmationStep
          title="common.deleteTab"
          content={deleteContent}
          buttonContent="action.deleteTab"
          onConfirm={onDelete}
          onBack={handleBack}
          onClose={onClose}
        />
      );
    }

    return (
      <>
        <Popup.Header>
          {t('common.tabActions', {
            context: 'title',
          })}
        </Popup.Header>
        <Popup.Content>
          <Menu secondary vertical className={styles.menu}>
            <Menu.Item className={styles.menuItem} onClick={handleRenameClick}>
              <Icon name="pencil" className={styles.menuItemIcon} />
              {t('action.rename')}
            </Menu.Item>
            {withMove && (
              <Menu.Item
                disabled={!canMoveLeft}
                className={styles.menuItem}
                onClick={handleMoveLeftClick}
              >
                <Icon name="arrow left" className={styles.menuItemIcon} />
                {t('action.moveLeft')}
              </Menu.Item>
            )}
            {withMove && (
              <Menu.Item
                disabled={!canMoveRight}
                className={styles.menuItem}
                onClick={handleMoveRightClick}
              >
                <Icon name="arrow right" className={styles.menuItemIcon} />
                {t('action.moveRight')}
              </Menu.Item>
            )}
            {!isOwner && (
              <Menu.Item className={styles.menuItem} onClick={handleDeleteClick}>
                <Icon name="trash alternate outline" className={styles.menuItemIcon} />
                {t('action.deleteTab')}
              </Menu.Item>
            )}
          </Menu>
        </Popup.Content>
      </>
    );
  },
);

ActionsStep.propTypes = {
  isOwner: PropTypes.bool.isRequired,
  withMove: PropTypes.bool.isRequired,
  canMoveLeft: PropTypes.bool.isRequired,
  canMoveRight: PropTypes.bool.isRequired,
  deleteContent: PropTypes.string.isRequired,
  onRename: PropTypes.func.isRequired,
  onMove: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ActionsStep;
