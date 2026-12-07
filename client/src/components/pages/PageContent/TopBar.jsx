/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import Paths from '../../../constants/Paths';
import PagePermissionsStep from '../../page-permissions/PagePermissionsStep';
import ActionsStep from '../PageTree/ActionsStep';

import styles from './TopBar.module.scss';

const noop = () => {};

const TopBar = React.memo(
  ({
    pageId,
    pageName,
    projectName,
    boardName,
    ancestors,
    saveState,
    cutsTotal,
    canManage,
    canOpenActions,
    isDrawerOpened,
    presenceRef,
    onDrawerToggle,
    onExpandAll,
    onCollapseAll,
  }) => {
    const [t] = useTranslation();

    const PermissionsPopup = usePopup(PagePermissionsStep, {
      position: 'bottom right',
    });

    const ActionsPopup = usePopup(ActionsStep, {
      position: 'bottom right',
    });

    return (
      <div className={styles.wrapper}>
        <button
          type="button"
          aria-controls="pages-sidebar"
          aria-expanded={isDrawerOpened}
          aria-label={t('action.showPageTree')}
          className={styles.drawerButton}
          onClick={onDrawerToggle}
        >
          <Icon fitted name="columns" />
        </button>
        <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
          <span className={classNames(styles.crumb, styles.crumbProject)}>
            {projectName || t('common.unknownProject')}
          </span>
          <span className={classNames(styles.separator, styles.crumbProject)}>/</span>
          <span className={styles.crumb}>{boardName || t('common.general')}</span>
          {ancestors.map((ancestor) => (
            <React.Fragment key={ancestor.id}>
              <span className={styles.separator}>/</span>
              <Link to={Paths.PAGE.replace(':id', ancestor.id)} className={styles.crumb}>
                {ancestor.name}
              </Link>
            </React.Fragment>
          ))}
          <span className={styles.separator}>/</span>
          <span aria-current="page" className={classNames(styles.crumb, styles.crumbCurrent)}>
            {pageName}
          </span>
        </nav>
        <span className={styles.saveState} role="status" data-testid="page-save-state">
          {saveState === 'saving' ? t('common.saving') : t('common.saved')}
        </span>
        <div className={styles.spacer} />
        <div ref={presenceRef} className={styles.presence} />
        {cutsTotal > 0 && (
          <>
            <button type="button" className={styles.button} onClick={onExpandAll}>
              {t('action.expandAll')}
            </button>
            <button type="button" className={styles.button} onClick={onCollapseAll}>
              {t('action.collapseAll')}
            </button>
          </>
        )}
        {canManage && (
          <PermissionsPopup pageId={pageId}>
            <button type="button" className={styles.shareButton}>
              <Icon fitted name="user plus" />
              {t('action.share')}
            </button>
          </PermissionsPopup>
        )}
        {canOpenActions && (
          <ActionsPopup pageId={pageId} onChildCreate={noop}>
            <button type="button" aria-label={t('action.more')} className={styles.moreButton}>
              <Icon fitted name="ellipsis horizontal" />
            </button>
          </ActionsPopup>
        )}
      </div>
    );
  },
);

TopBar.propTypes = {
  pageId: PropTypes.string.isRequired,
  pageName: PropTypes.string.isRequired,
  projectName: PropTypes.string,
  boardName: PropTypes.string,
  ancestors: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }))
    .isRequired,
  saveState: PropTypes.oneOf(['saved', 'saving']).isRequired,
  cutsTotal: PropTypes.number.isRequired,
  canManage: PropTypes.bool.isRequired,
  canOpenActions: PropTypes.bool.isRequired,
  isDrawerOpened: PropTypes.bool.isRequired,
  presenceRef: PropTypes.func.isRequired,
  onDrawerToggle: PropTypes.func.isRequired,
  onExpandAll: PropTypes.func.isRequired,
  onCollapseAll: PropTypes.func.isRequired,
};

TopBar.defaultProps = {
  projectName: undefined,
  boardName: undefined,
};

export default TopBar;
