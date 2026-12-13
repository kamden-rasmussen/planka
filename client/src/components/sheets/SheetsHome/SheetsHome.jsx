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
import NewSheetModal from '../NewSheetModal';
import ProjectGroup from './ProjectGroup';

import styles from './SheetsHome.module.scss';

const SheetsHome = React.memo(() => {
  const allGroups = useSelector(selectors.selectSheetsHomeGroupsForCurrentUser);

  // ?project=<id>[&board=<id>|general]: only that project or board (from the breadcrumb of a sheet)
  const [searchParams] = useSearchParams();
  const filterProjectId = searchParams.get('project');
  const filterBoardId = searchParams.get('board');

  const groups = useMemo(
    () => filterHomeGroups(allGroups, filterProjectId, filterBoardId, 'generalSheetIds'),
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
  const [isNewSheetOpened, setIsNewSheetOpened] = useState(false);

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

  const handleNewSheetClick = useCallback(() => {
    setIsNewSheetOpened(true);
  }, []);

  const handleNewSheetClose = useCallback(() => {
    setIsNewSheetOpened(false);
  }, []);

  return (
    <div className={styles.wrapper}>
      <div className={styles.content}>
        <div className={styles.header}>
          <div>
            <h1 className={styles.title}>{t('common.sheets')}</h1>
            {filter ? (
              <nav aria-label="Breadcrumb" className={styles.subtitle}>
                <Link to={Paths.SHEETS} className={styles.filterLink}>
                  {t('common.allSheets')}
                </Link>
                <span className={styles.filterSeparator}>/</span>
                {filterBoardId ? (
                  <Link
                    to={getHomeFilterPath(Paths.SHEETS, filterProjectId)}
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
              <p className={styles.subtitle}>{t('common.sheetsHomeSubtitle')}</p>
            )}
          </div>
          {projects.length > 0 && (
            <button type="button" className={styles.newButton} onClick={handleNewSheetClick}>
              {t('action.newSheet')}
            </button>
          )}
        </div>
        {groups.length === 0 ? (
          <div className={styles.empty}>{t('common.noSheetsAvailable')}</div>
        ) : (
          groups.map((group) => (
            <ProjectGroup
              key={group.projectId}
              projectId={group.projectId}
              projectName={group.projectName}
              boardGroups={group.boardGroups}
              generalSheetIds={group.generalSheetIds}
            />
          ))
        )}
      </div>
      {isNewSheetOpened && <NewSheetModal projects={projects} onClose={handleNewSheetClose} />}
    </div>
  );
});

export default SheetsHome;
