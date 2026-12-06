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

import styles from './ActionsStep.module.scss';

const StepTypes = {
  RENAME: 'RENAME',
  ADD_SUBPAGE: 'ADD_SUBPAGE',
  DELETE: 'DELETE',
};

const ActionsStep = React.memo(({ pageId, onChildCreate, onClose }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);

  const page = useSelector((state) => selectPageById(state, pageId));

  // Duplicating a root page needs a project manager (or an admin).
  const canDuplicate = useSelector(
    (state) => !!page.parentId || selectors.selectIsCurrentUserManagerForPage(state, pageId),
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

  const handleRenameClick = useCallback(() => {
    openStep(StepTypes.RENAME);
  }, [openStep]);

  const handleAddSubpageClick = useCallback(() => {
    openStep(StepTypes.ADD_SUBPAGE);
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
          <Menu.Item className={styles.menuItem} onClick={handleRenameClick}>
            <Icon name="pencil" className={styles.menuItemIcon} />
            {t('action.rename')}
          </Menu.Item>
          <Menu.Item className={styles.menuItem} onClick={handleAddSubpageClick}>
            <Icon name="plus" className={styles.menuItemIcon} />
            {t('action.addSubpage')}
          </Menu.Item>
          {canDuplicate && (
            <Menu.Item className={styles.menuItem} onClick={handleDuplicateClick}>
              <Icon name="copy outline" className={styles.menuItemIcon} />
              {t('action.duplicate')}
            </Menu.Item>
          )}
          <Menu.Item className={styles.menuItem} onClick={handleDeleteClick}>
            <Icon name="trash alternate outline" className={styles.menuItemIcon} />
            {t('action.deletePage')}
          </Menu.Item>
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
