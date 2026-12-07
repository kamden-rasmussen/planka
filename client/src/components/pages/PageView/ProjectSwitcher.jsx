/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';

import styles from './ProjectSwitcher.module.scss';

const COLORS = ['#e8590c', '#3b5bdb', '#2f9e44', '#7048e8', '#c2255c', '#0c8599', '#9c6b00'];

const getColor = (id) => {
  let sum = 0;

  for (let i = 0; i < id.length; i += 1) {
    sum = (sum * 31 + id.charCodeAt(i)) % 1000003;
  }

  return COLORS[sum % COLORS.length];
};

const getInitial = (name) => ([...(name || '?')][0] || '?').toUpperCase();

// Project of the page view and the way to the pages of the other projects
const ProjectSwitcher = React.memo(({ projectId, projectName }) => {
  const groups = useSelector(selectors.selectPagesHomeGroupsForCurrentUser);

  const [t] = useTranslation();
  const [isOpened, setIsOpened] = useState(false);

  const wrapperRef = useRef(null);

  const handleToggleClick = useCallback(() => {
    setIsOpened((prevIsOpened) => !prevIsOpened);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpened(false);
  }, []);

  useEffect(() => {
    if (!isOpened) {
      return undefined;
    }

    const handleDocumentPointerDown = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpened(false);
      }
    };

    const handleDocumentKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpened(false);
      }
    };

    document.addEventListener('pointerdown', handleDocumentPointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown);
    };
  }, [isOpened]);

  const name = projectName || t('common.unknownProject');

  return (
    <div ref={wrapperRef} className={styles.wrapper}>
      <button
        type="button"
        aria-expanded={isOpened}
        aria-haspopup="menu"
        className={styles.button}
        onClick={handleToggleClick}
      >
        <span className={styles.badge} style={{ background: getColor(projectId) }}>
          {getInitial(projectName)}
        </span>
        <span className={styles.name}>{name}</span>
        <Icon fitted name="angle down" className={styles.chevron} />
      </button>
      {isOpened && (
        <div role="menu" className={styles.menu}>
          {groups.map((group) => (
            <Link
              key={group.projectId}
              role="menuitem"
              to={
                group.rootPageIds.length > 0
                  ? Paths.PAGE.replace(':id', group.rootPageIds[0])
                  : Paths.PAGES
              }
              className={classNames(
                styles.menuItem,
                group.projectId === projectId && styles.menuItemActive,
              )}
              onClick={handleClose}
            >
              <span className={styles.badge} style={{ background: getColor(group.projectId) }}>
                {getInitial(group.projectName)}
              </span>
              <span className={styles.name}>{group.projectName || t('common.unknownProject')}</span>
            </Link>
          ))}
          <Link role="menuitem" to={Paths.PAGES} className={styles.menuItem} onClick={handleClose}>
            <Icon fitted name="th large" className={styles.menuIcon} />
            <span className={styles.name}>{t('common.allPages')}</span>
          </Link>
        </div>
      )}
    </div>
  );
});

ProjectSwitcher.propTypes = {
  projectId: PropTypes.string.isRequired,
  projectName: PropTypes.string,
};

ProjectSwitcher.defaultProps = {
  projectName: undefined,
};

export default ProjectSwitcher;
