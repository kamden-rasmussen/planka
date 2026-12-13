/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import Paths from '../../../constants/Paths';
import {
  getHomeFilterPath,
  getProjectColor,
  getProjectInitial,
} from '../../../utils/pages-home';
import BoardCard from './BoardCard';

import styles from './ProjectGroup.module.scss';

const ProjectGroup = React.memo(({ projectId, projectName, boardGroups, generalPageIds }) => {
  const [t] = useTranslation();

  const name = projectName || t('common.unknownProject');
  const isEmpty = boardGroups.length === 0 && generalPageIds.length === 0;

  return (
    <section className={styles.wrapper}>
      <h2 className={styles.header}>
        <span className={styles.badge} style={{ background: getProjectColor(projectId) }}>
          {getProjectInitial(name)}
        </span>
        <Link
          to={getHomeFilterPath(Paths.PAGES, projectId)}
          className={styles.headerLink}
        >
          {name}
        </Link>
      </h2>
      {isEmpty ? (
        <div className={styles.empty}>{t('common.noPagesYet')}</div>
      ) : (
        <div className={styles.grid}>
          {boardGroups.map((boardGroup) => (
            <BoardCard
              key={boardGroup.id}
              name={boardGroup.name}
              to={getHomeFilterPath(Paths.PAGES, projectId, boardGroup.id)} pageIds={boardGroup.pageIds} />
          ))}
          {generalPageIds.length > 0 && (
            <BoardCard
              name={t('common.general')}
              to={getHomeFilterPath(Paths.PAGES, projectId, null)} pageIds={generalPageIds} />
          )}
        </div>
      )}
    </section>
  );
});

ProjectGroup.propTypes = {
  projectId: PropTypes.string.isRequired,
  projectName: PropTypes.string,
  boardGroups: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      pageIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    }),
  ).isRequired,
  generalPageIds: PropTypes.arrayOf(PropTypes.string).isRequired,
};

ProjectGroup.defaultProps = {
  projectName: null,
};

export default ProjectGroup;
