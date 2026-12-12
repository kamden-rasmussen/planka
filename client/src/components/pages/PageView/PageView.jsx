/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button } from 'semantic-ui-react';

import selectors from '../../../selectors';
import PageTree from '../PageTree';
import PageContent from '../PageContent';
import ProjectSwitcher from './ProjectSwitcher';
import NewPageButton from './NewPageButton';

import styles from './PageView.module.scss';

const PageView = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectOwnerPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectProjectById = useMemo(() => selectors.makeSelectProjectById(), []);

  const page = useSelector((state) => selectPageById(state, id));

  // A tab is shown as the page it belongs to (in the tree and the window title)
  const ownerId = page.isTab && page.parentId ? page.parentId : id;
  const ownerPage = useSelector((state) => selectOwnerPageById(state, ownerId)) || page;

  const project = useSelector((state) => selectProjectById(state, page.projectId));

  const [t] = useTranslation();
  const [isDrawerOpened, setIsDrawerOpened] = useState(false);

  const handleDrawerToggleClick = useCallback(() => {
    setIsDrawerOpened((prevIsDrawerOpened) => !prevIsDrawerOpened);
  }, []);

  const handleDrawerClose = useCallback(() => {
    setIsDrawerOpened(false);
  }, []);

  useEffect(() => {
    setIsDrawerOpened(false);
  }, [id]);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = project ? `${ownerPage.name} | ${project.name}` : ownerPage.name;

    return () => {
      document.title = prevTitle;
    };
  }, [ownerPage.name, project]);

  return (
    <div className={styles.wrapper}>
      <aside
        id="pages-sidebar"
        className={classNames(styles.sidebar, isDrawerOpened && styles.sidebarOpened)}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.switcher}>
            <ProjectSwitcher projectId={page.projectId} projectName={project && project.name} />
          </div>
          <Button
            icon="close"
            aria-label={t('action.hidePageTree')}
            className={styles.drawerCloseButton}
            onClick={handleDrawerClose}
          />
        </div>
        <div className={styles.sidebarContent}>
          <PageTree
            projectId={page.projectId}
            currentPageId={ownerId}
            onNavigate={handleDrawerClose}
          />
        </div>
        <div className={styles.sidebarFooter}>
          <NewPageButton projectId={page.projectId} />
        </div>
      </aside>
      {isDrawerOpened && (
        <button
          type="button"
          aria-label={t('action.hidePageTree')}
          className={styles.backdrop}
          onClick={handleDrawerClose}
        />
      )}
      <main className={styles.main}>
        <PageContent
          id={id}
          isDrawerOpened={isDrawerOpened}
          onDrawerToggle={handleDrawerToggleClick}
        />
      </main>
    </div>
  );
});

PageView.propTypes = {
  id: PropTypes.string.isRequired,
};

export default PageView;
