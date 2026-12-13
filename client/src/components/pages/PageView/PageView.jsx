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
import { useWindowWidth } from '../../../lib/hooks';
import PageTree from '../PageTree';
import PageContent from '../PageContent';
import ProjectSwitcher from './ProjectSwitcher';
import NewPageButton from './NewPageButton';

import styles from './PageView.module.scss';

// $drawer-breakpoint of the theme: narrower, the sidebar is a drawer over the page
const DRAWER_BREAKPOINT = 1024;

const SIDEBAR_HIDDEN_KEY = 'planka.pages.sidebarHidden';

const readIsSidebarHidden = () => {
  try {
    return window.localStorage.getItem(SIDEBAR_HIDDEN_KEY) === 'true';
  } catch {
    return false;
  }
};

const writeIsSidebarHidden = (isSidebarHidden) => {
  try {
    window.localStorage.setItem(SIDEBAR_HIDDEN_KEY, String(isSidebarHidden));
  } catch {
    /* empty */
  }
};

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
  // At desktop widths the sidebar can be hidden for a wider view (remembered in this browser)
  const [isSidebarHidden, setIsSidebarHidden] = useState(readIsSidebarHidden);

  const isNarrow = useWindowWidth() < DRAWER_BREAKPOINT;

  const handleDrawerToggleClick = useCallback(() => {
    if (isNarrow) {
      setIsDrawerOpened((prevIsDrawerOpened) => !prevIsDrawerOpened);
    } else {
      setIsSidebarHidden((prevIsSidebarHidden) => !prevIsSidebarHidden);
    }
  }, [isNarrow]);

  const handleDrawerClose = useCallback(() => {
    setIsDrawerOpened(false);
  }, []);

  const handleSidebarCloseClick = useCallback(() => {
    if (isNarrow) {
      setIsDrawerOpened(false);
    } else {
      setIsSidebarHidden(true);
    }
  }, [isNarrow]);

  useEffect(() => {
    writeIsSidebarHidden(isSidebarHidden);
  }, [isSidebarHidden]);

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
        className={classNames(
          styles.sidebar,
          isDrawerOpened && styles.sidebarOpened,
          isSidebarHidden && styles.sidebarHidden,
        )}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.switcher}>
            <ProjectSwitcher projectId={page.projectId} projectName={project && project.name} />
          </div>
          <Button
            icon="close"
            aria-label={t('action.hidePageTree')}
            className={styles.drawerCloseButton}
            onClick={handleSidebarCloseClick}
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
          isDrawerOpened={isNarrow ? isDrawerOpened : !isSidebarHidden}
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
