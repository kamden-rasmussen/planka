/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';
import {
  filterHomeGroups,
  GENERAL_BOARD,
  getHomeFilterPath,
} from '../../../utils/pages-home';
import NewPageModal from '../NewPageModal';
import ProjectGroup from './ProjectGroup';

import styles from './PagesHome.module.scss';

const PagesHome = React.memo(() => {
  const allGroups = useSelector(selectors.selectPagesHomeGroupsForCurrentUser);

  // ?project=<id>[&board=<id>|general]: only that project or board (from the breadcrumb of a page)
  const [searchParams] = useSearchParams();
  const filterProjectId = searchParams.get('project');
  const filterBoardId = searchParams.get('board');

  const groups = useMemo(
    () => filterHomeGroups(allGroups, filterProjectId, filterBoardId, 'generalPageIds'),
    [allGroups, filterProjectId, filterBoardId],
  );

  const filter = useMemo(() => {
    if (!filterProjectId) {
      return null;
    }

    const group = allGroups.find((item) => item.projectId === filterProjectId);

    let boardName = null;

    if (filterBoardId) {
      const board =
        group && group.boards.find((item) => item.id === filterBoardId);

      boardName = board ? board.name : null;
    }

    return {
      projectName: group ? group.projectName : null,
      boardName,
      isGeneral: filterBoardId === GENERAL_BOARD,
    };
  }, [allGroups, filterProjectId, filterBoardId]);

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
            {filter ? (
              <nav aria-label="Breadcrumb" className={styles.subtitle}>
                <Link to={Paths.PAGES} className={styles.filterLink}>
                  {t('common.allPages')}
                </Link>
                <span className={styles.filterSeparator}>/</span>
                {filterBoardId ? (
                  <Link
                    to={getHomeFilterPath(Paths.PAGES, filterProjectId)}
                    className={styles.filterLink}
                  >
                    {filter.projectName || t('common.unknownProject')}
                  </Link>
                ) : (
                  <span className={styles.filterCurrent}>
                    {filter.projectName || t('common.unknownProject')}
                  </span>
                )}
                {filterBoardId && (
                  <>
                    <span className={styles.filterSeparator}>/</span>
                    <span className={styles.filterCurrent}>
                      {filter.isGeneral ? t('common.general') : filter.boardName || filterBoardId}
                    </span>
                  </>
                )}
              </nav>
            ) : (
              <p className={styles.subtitle}>{t('common.pagesHomeSubtitle')}</p>
            )}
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
