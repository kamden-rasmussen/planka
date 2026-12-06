/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import ProjectGroup from './ProjectGroup';

import styles from './PagesHome.module.scss';

const PagesHome = React.memo(() => {
  const groups = useSelector(selectors.selectPagesHomeGroupsForCurrentUser);

  const [t] = useTranslation();

  return (
    <div className={styles.wrapper}>
      <div className={styles.content}>
        <h1 className={styles.title}>
          <Icon name="file alternate outline" className={styles.titleIcon} />
          {t('common.pages')}
        </h1>
        {groups.length === 0 ? (
          <div className={styles.empty}>{t('common.noPagesAvailable')}</div>
        ) : (
          groups.map((group) => (
            <ProjectGroup
              key={group.projectId}
              projectId={group.projectId}
              projectName={group.projectName}
              rootPageIds={group.rootPageIds}
              canAdd={group.canAdd}
            />
          ))
        )}
      </div>
    </div>
  );
});

export default PagesHome;
