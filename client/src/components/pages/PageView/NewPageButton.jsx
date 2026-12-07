/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import NewPageModal from '../NewPageModal';

import styles from './NewPageButton.module.scss';

// Opens the New page dialog of the Pages home (project preselected) for those who can create pages
const NewPageButton = React.memo(({ projectId }) => {
  const groups = useSelector(selectors.selectPagesHomeGroupsForCurrentUser);

  const [t] = useTranslation();
  const [isOpened, setIsOpened] = useState(false);

  const projects = useMemo(
    () =>
      groups
        .filter((group) => group.canAdd)
        .map((group) => ({
          id: group.projectId,
          name: group.projectName,
          boards: group.boards,
          templates: group.templates,
        })),
    [groups],
  );

  const handleClick = useCallback(() => {
    setIsOpened(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpened(false);
  }, []);

  if (projects.length === 0) {
    return null;
  }

  return (
    <>
      <button type="button" className={styles.button} onClick={handleClick}>
        <Icon fitted name="plus" className={styles.icon} />
        {t('action.newPage')}
      </button>
      {isOpened && (
        <NewPageModal projects={projects} defaultProjectId={projectId} onClose={handleClose} />
      )}
    </>
  );
});

NewPageButton.propTypes = {
  projectId: PropTypes.string.isRequired,
};

export default NewPageButton;
