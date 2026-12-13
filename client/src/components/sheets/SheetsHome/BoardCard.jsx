/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import SheetLink from './SheetLink';

import styles from './BoardCard.module.scss';

// A board of a project with its root sheets (the board is null for the "General" card).
const BoardCard = React.memo(({ name, to, sheetIds }) => {
  const [t] = useTranslation();

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16M15 4v16" />
        </svg>
        <Link to={to} className={styles.name}>
          {name}
        </Link>
        <span className={styles.count}>{t('common.sheetCount', { count: sheetIds.length })}</span>
      </div>
      {sheetIds.map((sheetId) => (
        <SheetLink key={sheetId} id={sheetId} />
      ))}
    </section>
  );
});

BoardCard.propTypes = {
  name: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
  sheetIds: PropTypes.arrayOf(PropTypes.string).isRequired,
};

export default BoardCard;
