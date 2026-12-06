/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';
import PageTree from '../PageTree';
import PageContent from '../PageContent';

import styles from './PageView.module.scss';

const PageView = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectProjectById = useMemo(() => selectors.makeSelectProjectById(), []);

  const page = useSelector((state) => selectPageById(state, id));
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
    document.title = project ? `${page.name} | ${project.name}` : page.name;

    return () => {
      document.title = prevTitle;
    };
  }, [page.name, project]);

  return (
    <div className={styles.wrapper}>
      <aside className={classNames(styles.sidebar, isDrawerOpened && styles.sidebarOpened)}>
        <div className={styles.sidebarHeader}>
          <Link to={Paths.PAGES} className={styles.backLink} title={t('common.pages')}>
            <Icon name="arrow left" />
          </Link>
          <span className={styles.projectName}>
            {project ? project.name : t('common.unknownProject')}
          </span>
          <Button
            icon="close"
            aria-label={t('action.hidePageTree')}
            className={styles.drawerCloseButton}
            onClick={handleDrawerClose}
          />
        </div>
        <div className={styles.sidebarContent}>
          <PageTree projectId={page.projectId} currentPageId={id} onNavigate={handleDrawerClose} />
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
        <Button
          basic
          inverted
          size="small"
          icon="sidebar"
          content={t('action.showPageTree')}
          className={styles.drawerToggleButton}
          onClick={handleDrawerToggleClick}
        />
        <PageContent id={id} />
      </main>
    </div>
  );
});

PageView.propTypes = {
  id: PropTypes.string.isRequired,
};

export default PageView;
