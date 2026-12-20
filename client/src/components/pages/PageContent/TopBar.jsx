/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import Paths from '../../../constants/Paths';
import { getHomeFilterPath } from '../../../utils/pages-home';
import AppTopBar from '../../common/AppTopBar';
import PagePermissionsStep from '../../page-permissions/PagePermissionsStep';
import ActionsStep from '../PageTree/ActionsStep';

const noop = () => {};

// The Pages top bar: the shared AppTopBar with the page tree drawer, the ancestors breadcrumb,
// expand/collapse of the cuts, and the page's share and actions popups.
const TopBar = React.memo(
  ({
    pageId,
    pageName,
    projectId,
    projectName,
    boardId,
    boardName,
    ancestors,
    saveState,
    cutsTotal,
    canManage,
    canOpenActions,
    isDrawerOpened,
    commentsCount,
    isCommentsAvailable,
    isCommentsOpened,
    presenceRef,
    onCommentsToggle,
    onDrawerToggle,
    onExpandAll,
    onCollapseAll,
  }) => {
    const [t] = useTranslation();

    const breadcrumb = useMemo(
      () => ({
        projectName,
        projectTo: projectId && getHomeFilterPath(Paths.PAGES, projectId),
        boardName,
        boardTo: projectId && getHomeFilterPath(Paths.PAGES, projectId, boardId),
        ancestors: ancestors.map((ancestor) => ({
          id: ancestor.id,
          name: ancestor.name,
          to: Paths.PAGE.replace(':id', ancestor.id),
        })),
        currentName: pageName,
      }),
      [projectId, projectName, boardId, boardName, ancestors, pageName],
    );

    const drawer = useMemo(
      () => ({
        controls: 'pages-sidebar',
        label: isDrawerOpened ? t('action.hidePageTree') : t('action.showPageTree'),
        isOpened: isDrawerOpened,
        onToggle: onDrawerToggle,
      }),
      [t, isDrawerOpened, onDrawerToggle],
    );

    const share = useMemo(
      () => (canManage ? { Step: PagePermissionsStep, stepProps: { pageId } } : undefined),
      [canManage, pageId],
    );

    const more = useMemo(
      () =>
        canOpenActions
          ? { Step: ActionsStep, stepProps: { pageId, onChildCreate: noop } }
          : undefined,
      [canOpenActions, pageId],
    );

    return (
      <AppTopBar
        breadcrumb={breadcrumb}
        drawer={drawer}
        saveState={saveState}
        saveStateTestId="page-save-state"
        presenceRef={presenceRef}
        actions={
          cutsTotal > 0 || isCommentsAvailable ? (
            <>
              {cutsTotal > 0 && (
                <>
                  <AppTopBar.Button onClick={onExpandAll}>{t('action.expandAll')}</AppTopBar.Button>
                  <AppTopBar.Button onClick={onCollapseAll}>
                    {t('action.collapseAll')}
                  </AppTopBar.Button>
                </>
              )}
              {isCommentsAvailable && (
                <AppTopBar.Button
                  aria-pressed={isCommentsOpened}
                  data-testid="page-comments-toggle"
                  onClick={onCommentsToggle}
                >
                  {commentsCount > 0
                    ? `${t('common.comments')} (${commentsCount})`
                    : t('common.comments')}
                </AppTopBar.Button>
              )}
            </>
          ) : null
        }
        share={share}
        more={more}
      />
    );
  },
);

TopBar.propTypes = {
  pageId: PropTypes.string.isRequired,
  pageName: PropTypes.string.isRequired,
  projectId: PropTypes.string,
  projectName: PropTypes.string,
  boardId: PropTypes.string,
  boardName: PropTypes.string,
  ancestors: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }))
    .isRequired,
  saveState: PropTypes.oneOf(['saved', 'saving']).isRequired,
  cutsTotal: PropTypes.number.isRequired,
  canManage: PropTypes.bool.isRequired,
  canOpenActions: PropTypes.bool.isRequired,
  isDrawerOpened: PropTypes.bool.isRequired,
  commentsCount: PropTypes.number.isRequired,
  isCommentsAvailable: PropTypes.bool.isRequired,
  isCommentsOpened: PropTypes.bool.isRequired,
  presenceRef: PropTypes.func.isRequired,
  onCommentsToggle: PropTypes.func.isRequired,
  onDrawerToggle: PropTypes.func.isRequired,
  onExpandAll: PropTypes.func.isRequired,
  onCollapseAll: PropTypes.func.isRequired,
};

TopBar.defaultProps = {
  projectId: undefined,
  projectName: undefined,
  boardId: undefined,
  boardName: undefined,
};

export default TopBar;
