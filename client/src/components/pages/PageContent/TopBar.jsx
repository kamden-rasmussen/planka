/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import Paths from '../../../constants/Paths';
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

    const breadcrumb = useMemo(
      () => ({
        projectName,
        boardName,
        ancestors: ancestors.map((ancestor) => ({
          id: ancestor.id,
          name: ancestor.name,
          to: Paths.PAGE.replace(':id', ancestor.id),
        })),
        currentName: pageName,
      }),
      [projectName, boardName, ancestors, pageName],
    );

    const drawer = useMemo(
      () => ({
        controls: 'pages-sidebar',
        label: t('action.showPageTree'),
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
          cutsTotal > 0 ? (
            <>
              <AppTopBar.Button onClick={onExpandAll}>{t('action.expandAll')}</AppTopBar.Button>
              <AppTopBar.Button onClick={onCollapseAll}>{t('action.collapseAll')}</AppTopBar.Button>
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
