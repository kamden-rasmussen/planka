/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import entryActions from '../../../entry-actions';
import { readCollapsedProjectIds, writeCollapsedProjectIds } from './collapsed-storage';
import PageLink from './PageLink';
import PageNameStep from '../PageNameStep';

import styles from './ProjectGroup.module.scss';

const ProjectGroup = React.memo(({ projectId, projectName, rootPageIds, canAdd }) => {
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [isCollapsed, setIsCollapsed] = useState(() =>
    readCollapsedProjectIds().includes(projectId),
  );

  const handleToggleClick = useCallback(() => {
    setIsCollapsed((prevIsCollapsed) => {
      const nextIsCollapsed = !prevIsCollapsed;
      const collapsedIds = readCollapsedProjectIds().filter((id) => id !== projectId);

      writeCollapsedProjectIds(nextIsCollapsed ? [...collapsedIds, projectId] : collapsedIds);
      return nextIsCollapsed;
    });
  }, [projectId]);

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

  const NewPagePopup = usePopup(PageNameStep);

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <button
          type="button"
          aria-expanded={!isCollapsed}
          className={styles.toggleButton}
          onClick={handleToggleClick}
        >
          <Icon
            name="caret right"
            className={classNames(styles.toggleIcon, !isCollapsed && styles.toggleIconExpanded)}
          />
          <span className={styles.name}>{projectName || t('common.unknownProject')}</span>
          <span className={styles.counter}>{rootPageIds.length}</span>
        </button>
        {canAdd && (
          <NewPagePopup
            title="common.newPage"
            buttonContent="action.createPage"
            onSubmit={handleCreate}
          >
            <Button size="small" className={styles.addButton}>
              <Icon name="plus" />
              {t('action.newPage')}
            </Button>
          </NewPagePopup>
        )}
      </div>
      {!isCollapsed && (
        <div className={styles.pages}>
          {rootPageIds.length > 0 ? (
            rootPageIds.map((pageId) => <PageLink key={pageId} id={pageId} />)
          ) : (
            <div className={styles.empty}>{t('common.noPagesYet')}</div>
          )}
        </div>
      )}
    </div>
  );
});

ProjectGroup.propTypes = {
  projectId: PropTypes.string.isRequired,
  projectName: PropTypes.string,
  rootPageIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  canAdd: PropTypes.bool.isRequired,
};

ProjectGroup.defaultProps = {
  projectName: null,
};

export default ProjectGroup;
