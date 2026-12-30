/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import classNames from 'classnames';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router';
import { Button, Icon, Menu } from 'semantic-ui-react';
import { useTranslation } from 'react-i18next';
import { usePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import Paths from '../../../constants/Paths';
import { BoardMembershipRoles, BoardViews, UserRoles } from '../../../constants/Enums';
import isAppDetailPath from '../../../utils/is-app-detail-path';
import UserAvatar from '../../users/UserAvatar';
import UserActionsStep from '../../users/UserActionsStep';
import NotificationsStep from '../../notifications/NotificationsStep';

import styles from './Header.module.scss';

const POPUP_PROPS = {
  position: 'bottom right',
};

const Header = React.memo(() => {
  const user = useSelector(selectors.selectCurrentUser);
  const project = useSelector(selectors.selectCurrentProject);
  const board = useSelector(selectors.selectCurrentBoard);
  const notificationIds = useSelector(selectors.selectNotificationIdsForCurrentUser);
  const isFavoritesEnabled = useSelector(selectors.selectIsFavoritesEnabled);
  const isEditModeEnabled = useSelector(selectors.selectIsEditModeEnabled);
  const isPagesActive = useSelector(selectors.selectIsPagesAppActive);
  const isSheetsAppActive = useSelector(selectors.selectIsSheetsAppActive);
  const isPagesAppActive = isPagesActive || isSheetsAppActive; // a non-board app

  const withFavoritesToggler = useSelector(
    // TODO: use selector instead?
    (state) => selectors.selectFavoriteProjectIdsForCurrentUser(state).length > 0,
  );

  const { withEditModeToggler, canEditProject } = useSelector((state) => {
    if (!project) {
      return {
        withEditModeToggler: false,
        canEditProject: false,
      };
    }

    const isAdminInSharedProject = user.role === UserRoles.ADMIN && !project.ownerProjectManagerId;
    const isManager = selectors.selectIsCurrentUserManagerForCurrentProject(state);

    if (isAdminInSharedProject || isManager) {
      return {
        withEditModeToggler: true,
        canEditProject: isEditModeEnabled,
      };
    }

    if (!board) {
      return {
        withEditModeToggler: false,
        canEditProject: false,
      };
    }

    const boardMembership = selectors.selectCurrentUserMembershipForCurrentBoard(state);
    const isEditor = !!boardMembership && boardMembership.role === BoardMembershipRoles.EDITOR;

    return {
      withEditModeToggler: board.view === BoardViews.KANBAN && isEditor,
      canEditProject: false,
    };
  }, shallowEqual);

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const handleToggleFavoritesClick = useCallback(() => {
    dispatch(entryActions.toggleFavorites(!isFavoritesEnabled));
  }, [isFavoritesEnabled, dispatch]);

  const handleToggleEditModeClick = useCallback(() => {
    dispatch(entryActions.toggleEditMode(!isEditModeEnabled));
  }, [isEditModeEnabled, dispatch]);

  const handleProjectSettingsClick = useCallback(() => {
    if (!canEditProject) {
      return;
    }

    dispatch(entryActions.openProjectSettingsModal());
  }, [canEditProject, dispatch]);

  const { pathname } = useLocation();

  let mobileTitle = t('common.projects');
  let mobileBackTo;
  if (isPagesAppActive) {
    mobileTitle = isSheetsAppActive ? t('common.sheets') : t('common.pages');

    if (isAppDetailPath(pathname)) {
      mobileBackTo = isSheetsAppActive ? Paths.SHEETS : Paths.PAGES;
    }
  } else if (project) {
    mobileTitle = project.name;
    mobileBackTo = Paths.ROOT;
  }

  const NotificationsPopup = usePopup(NotificationsStep, POPUP_PROPS);
  const UserActionsPopup = usePopup(UserActionsStep, POPUP_PROPS);

  return (
    <div className={classNames(styles.wrapper, isPagesAppActive && styles.wrapperPages)}>
      <div className={styles.mobileTitle}>
        {mobileBackTo && (
          <Link to={mobileBackTo} aria-label={t('action.back')} className={styles.mobileBack}>
            <Icon fitted name="chevron left" />
          </Link>
        )}
        <span className={styles.mobileName}>{mobileTitle}</span>
        {canEditProject && !isPagesAppActive && (
          <button
            type="button"
            aria-label={t('common.settings')}
            className={styles.mobileEdit}
            onClick={handleProjectSettingsClick}
          >
            <Icon fitted name="pencil" size="small" />
          </button>
        )}
      </div>
      {(!project || isPagesAppActive) && (
        <Link to={Paths.ROOT} className={classNames(styles.logo, styles.title)}>
          PLANKA
        </Link>
      )}
      <Menu inverted size="large" className={styles.menu}>
        <Menu.Menu position="left" className={styles.apps}>
          <Menu.Item
            as={Link}
            to={Paths.ROOT}
            active={!isPagesAppActive}
            title={t('common.boards')}
            className={classNames(
              styles.item,
              styles.itemHoverable,
              styles.app,
              !isPagesAppActive && styles.appActive,
            )}
          >
            <Icon fitted name="columns" className={styles.appIcon} />
            <span className={styles.appName}>{t('common.boards')}</span>
          </Menu.Item>
          <Menu.Item
            as={Link}
            to={Paths.PAGES}
            active={isPagesActive}
            title={t('common.pages')}
            className={classNames(
              styles.item,
              styles.itemHoverable,
              styles.app,
              isPagesActive && styles.appActive,
            )}
          >
            <Icon fitted name="file alternate outline" className={styles.appIcon} />
            <span className={styles.appName}>{t('common.pages')}</span>
          </Menu.Item>
          <Menu.Item
            as={Link}
            to={Paths.SHEETS}
            active={isSheetsAppActive}
            title={t('common.sheets')}
            className={classNames(
              styles.item,
              styles.itemHoverable,
              styles.app,
              isSheetsAppActive && styles.appActive,
            )}
          >
            <Icon fitted name="table" className={styles.appIcon} />
            <span className={styles.appName}>{t('common.sheets')}</span>
          </Menu.Item>
        </Menu.Menu>
        {project && !isPagesAppActive && (
          <Menu.Menu position="left" className={styles.projectMenu}>
            <Menu.Item
              as={Link}
              to={Paths.ROOT}
              className={classNames(styles.item, styles.itemHoverable)}
            >
              <Icon fitted name="arrow left" />
            </Menu.Item>
            <Menu.Item className={classNames(styles.item, styles.title)}>
              {project.name}
              {canEditProject && (
                <Button className={styles.editButton} onClick={handleProjectSettingsClick}>
                  <Icon fitted name="pencil" size="small" />
                </Button>
              )}
            </Menu.Item>
          </Menu.Menu>
        )}
        <Menu.Menu position="right">
          {withFavoritesToggler && (
            <Menu.Item
              className={classNames(styles.item, styles.itemHoverable, styles.favoritesItem)}
              onClick={handleToggleFavoritesClick}
            >
              <Icon
                fitted
                name={isFavoritesEnabled ? 'star' : 'star outline'}
                className={classNames(isFavoritesEnabled && styles.itemIconEnabled)}
              />
            </Menu.Item>
          )}
          {withEditModeToggler && (
            <Menu.Item
              className={classNames(styles.item, styles.itemHoverable)}
              onClick={handleToggleEditModeClick}
            >
              <Icon
                fitted
                name={isEditModeEnabled ? 'unlock' : 'lock'}
                className={classNames(isEditModeEnabled && styles.itemIconEnabled)}
              />
            </Menu.Item>
          )}
          <NotificationsPopup>
            <Menu.Item
              className={classNames(styles.item, styles.itemHoverable, styles.notificationsItem)}
            >
              <Icon fitted name="bell" />
              {notificationIds.length > 0 && (
                <span className={styles.notification}>{notificationIds.length}</span>
              )}
            </Menu.Item>
          </NotificationsPopup>
          <UserActionsPopup>
            <Menu.Item className={classNames(styles.item, styles.itemHoverable)}>
              <span className={styles.userName}>{user.name}</span>
              <UserAvatar id={user.id} size="small" />
            </Menu.Item>
          </UserActionsPopup>
        </Menu.Menu>
      </Menu>
    </div>
  );
});

export default Header;
