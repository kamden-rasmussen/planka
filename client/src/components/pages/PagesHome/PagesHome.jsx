/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../../../selectors';
import NewPageModal from '../NewPageModal';
import ProjectGroup from './ProjectGroup';

import styles from './PagesHome.module.scss';

const PagesHome = React.memo(() => {
  const groups = useSelector(selectors.selectPagesHomeGroupsForCurrentUser);

  const [t] = useTranslation();
  const [isNewPageOpened, setIsNewPageOpened] = useState(false);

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

  const handleNewPageClick = useCallback(() => {
    setIsNewPageOpened(true);
  }, []);

  const handleNewPageClose = useCallback(() => {
    setIsNewPageOpened(false);
  }, []);

  return (
    <div className={styles.wrapper}>
      <div className={styles.content}>
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>{t('common.pages')}</h1>
            <p className={styles.subtitle}>{t('common.pagesHomeSubtitle')}</p>
          </div>
          {projects.length > 0 && (
            <button type="button" className={styles.newButton} onClick={handleNewPageClick}>
              {t('action.newPage')}
            </button>
          )}
        </div>
        {groups.length === 0 ? (
          <div className={styles.empty}>{t('common.noPagesAvailable')}</div>
        ) : (
          groups.map((group) => (
            <ProjectGroup
              key={group.projectId}
              projectId={group.projectId}
              projectName={group.projectName}
              boardGroups={group.boardGroups}
              generalPageIds={group.generalPageIds}
            />
          ))
        )}
      </div>
      {isNewPageOpened && <NewPageModal projects={projects} onClose={handleNewPageClose} />}
    </div>
  );
});

export default PagesHome;
