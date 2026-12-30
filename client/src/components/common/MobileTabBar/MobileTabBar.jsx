/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import classNames from 'classnames';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router';
import { Icon } from 'semantic-ui-react';
import { useTranslation } from 'react-i18next';
import { usePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';
import isAppDetailPath from '../../../utils/is-app-detail-path';
import NotificationsStep from '../../notifications/NotificationsStep';

import styles from './MobileTabBar.module.scss';

const MobileTabBar = React.memo(() => {
  const isPagesActive = useSelector(selectors.selectIsPagesAppActive);
  const isSheetsActive = useSelector(selectors.selectIsSheetsAppActive);
  const notificationIds = useSelector(selectors.selectNotificationIdsForCurrentUser);

  const { pathname } = useLocation();
  const [t] = useTranslation();

  const NotificationsPopup = usePopup(NotificationsStep, { position: 'top right' });

  // A page or sheet takes the whole screen; its header has the way back
  if (isAppDetailPath(pathname)) {
    return null;
  }

  const items = [
    [Paths.ROOT, 'columns', t('common.projects'), !isPagesActive && !isSheetsActive],
    [Paths.PAGES, 'file alternate outline', t('common.pages'), isPagesActive],
    [Paths.SHEETS, 'table', t('common.sheets'), isSheetsActive],
  ];

  return (
    <nav
      className={classNames(styles.wrapper, (isPagesActive || isSheetsActive) && styles.wrapperApp)}
      data-mobile-tabbar
    >
      {items.map(([to, icon, label, isActive]) => (
        <Link
          key={to}
          to={to}
          aria-current={isActive ? 'page' : undefined}
          className={classNames(styles.item, isActive && styles.itemActive)}
        >
          <Icon fitted name={icon} className={styles.icon} />
          {label}
        </Link>
      ))}
      <NotificationsPopup>
        <button type="button" className={styles.item}>
          <Icon fitted name="bell outline" className={styles.icon} />
          {t('common.notifications')}
          {notificationIds.length > 0 && (
            <span className={styles.badge}>{notificationIds.length}</span>
          )}
        </button>
      </NotificationsPopup>
    </nav>
  );
});

export default MobileTabBar;
