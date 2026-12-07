/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import PageNameStep from '../PageNameStep';

import styles from './NewPageButton.module.scss';

// Creates a root page in the project (shown to those who can create one)
const NewPageButton = React.memo(({ projectId }) => {
  const canCreateRoot = useSelector((state) =>
    selectors.selectCanCurrentUserCreateRootPage(state, projectId),
  );

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const handleCreate = useCallback(
    (name) => {
      dispatch(
        entryActions.createPage(projectId, {
          name,
        }),
      );
    },
    [projectId, dispatch],
  );

  const NewPagePopup = usePopup(PageNameStep, {
    position: 'top left',
  });

  if (!canCreateRoot) {
    return null;
  }

  return (
    <NewPagePopup title="common.newPage" buttonContent="action.createPage" onSubmit={handleCreate}>
      <button type="button" className={styles.button}>
        <Icon fitted name="plus" className={styles.icon} />
        {t('action.newPage')}
      </button>
    </NewPagePopup>
  );
});

NewPageButton.propTypes = {
  projectId: PropTypes.string.isRequired,
};

export default NewPageButton;
