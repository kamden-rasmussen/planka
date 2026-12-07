/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../../../selectors';
import NewSheetModal from '../NewSheetModal';
import ProjectGroup from './ProjectGroup';

import styles from './SheetsHome.module.scss';

const SheetsHome = React.memo(() => {
  const groups = useSelector(selectors.selectSheetsHomeGroupsForCurrentUser);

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
            <p className={styles.subtitle}>{t('common.sheetsHomeSubtitle')}</p>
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
