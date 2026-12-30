/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';

import { push, replace } from '../../../lib/redux-router';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import Paths from '../../../constants/Paths';
import { getHomeFilterPath } from '../../../utils/pages-home';
import { downloadSheetCsv } from '../../../utils/sheet-export';
import AppTopBar from '../../common/AppTopBar';
import SheetPermissionsStep from '../../sheet-permissions/SheetPermissionsStep';
import TitleField from '../../pages/PageContent/TitleField';
import SheetGrid from '../SheetGrid';
import ActionsStep from './ActionsStep';

import LinkedCards from '../../card-links/LinkedCards';
import TabBar from '../../tabs/TabBar';

import styles from './SheetView.module.scss';

const getTabPath = (tabId) => Paths.SHEET.replace(':id', tabId);

// `id` is the open tab: the sheet itself, or one of its tab sheets. The title, sharing and the
// actions are the sheet's, the grid is the tab's.
const SheetView = React.memo(({ id }) => {
  const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
  const selectOwnerSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
  const selectTabs = useMemo(() => selectors.makeSelectTabsBySheetId(), []);
  const selectChrome = useMemo(() => selectors.makeSelectSheetChromeById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForSheet(), []);
  const selectIsGranted = useMemo(() => selectors.makeSelectIsSheetGrantedToCurrentUser(), []);

  const sheet = useSelector((state) => selectSheetById(state, id));
  const tabsInfo = useSelector((state) => selectTabs(state, id));
  const ownerId = tabsInfo ? tabsInfo.ownerId : id;

  const ownerSheet = useSelector((state) => selectOwnerSheetById(state, ownerId));
  const chrome = useSelector((state) => selectChrome(state, ownerId));
  const permissions = useSelector((state) => selectPermissions(state, id));
  const isGranted = useSelector((state) => selectIsGranted(state, ownerId));

  const store = useStore();
  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [saveState, setSaveState] = useState('saved');
  const [presenceNode, setPresenceNode] = useState(null);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [isWriteDenied, setIsWriteDenied] = useState(false);
  const [isUnavailable, setIsUnavailable] = useState(false);

  const isFetching = !!sheet && !!sheet.isFetching;
  const isPersisted = !!sheet && sheet.isPersisted;

  // A refetch (after a reconnect) must not unmount the session: it may hold changes the server
  // does not have yet. The loader is only for the first load.
  const loadedSheetIdRef = useRef(null);

  if (isPersisted && !isFetching) {
    loadedSheetIdRef.current = id;
  }

  const isLoading = !isPersisted || (isFetching && loadedSheetIdRef.current !== id);

  const canEdit = permissions.canWrite && !isWriteDenied;

  const handleReset = useCallback((isNowUnavailable) => {
    if (isNowUnavailable) {
      setIsUnavailable(true);
    } else {
      setSessionIndex((prev) => prev + 1);
    }
  }, []);

  const handleWriteDenied = useCallback(() => {
    setIsWriteDenied(true);
  }, []);

  const handleNameUpdate = useCallback(
    (name) => {
      dispatch(entryActions.updateSheet(ownerId, { name }));
    },
    [ownerId, dispatch],
  );

  const activeTab = tabsInfo && tabsInfo.tabs.find((tab) => tab.id === id);

  const handleExportClick = useCallback(() => {
    // A tab is exported as "<sheet> - <tab>"
    const ownerName = (ownerSheet && ownerSheet.name) || 'sheet';

    downloadSheetCsv(
      id,
      selectors.selectAccessToken(store.getState()),
      activeTab && !activeTab.isOwner ? `${ownerName} - ${activeTab.name}` : ownerName,
    ).catch(() => {});
  }, [id, ownerSheet, activeTab, store]);

  // Arriving at a sheet (not switching its tabs) opens its first tab
  const shownOwnerIdRef = useRef(null);
  const firstTabId = tabsInfo && tabsInfo.tabs[0].id;

  useEffect(() => {
    if (!tabsInfo || shownOwnerIdRef.current === ownerId) {
      return;
    }

    shownOwnerIdRef.current = ownerId;

    if (id === ownerId && firstTabId !== ownerId) {
      dispatch(replace(Paths.SHEET.replace(':id', firstTabId)));
    }
  }, [tabsInfo, id, ownerId, firstTabId, dispatch]);

  const handleTabSelect = useCallback(
    (tabId) => {
      if (tabId !== id) {
        dispatch(push(Paths.SHEET.replace(':id', tabId)));
      }
    },
    [id, dispatch],
  );

  const handleTabAdd = useCallback(
    ({ name, position }) => {
      dispatch(
        entryActions.createSheet(sheet.projectId, {
          name,
          position,
          parentId: ownerId,
          isTab: true,
        }),
      );
    },
    [sheet, ownerId, dispatch],
  );

  const handleTabRename = useCallback(
    (tab, name) => {
      dispatch(entryActions.updateSheet(tab.id, tab.isOwner ? { tabName: name } : { name }));
    },
    [dispatch],
  );

  const handleTabReorder = useCallback(
    (tabIds) => {
      dispatch(entryActions.reorderSheetTabs(ownerId, tabIds));
    },
    [ownerId, dispatch],
  );

  const handleTabDelete = useCallback(
    (tab) => {
      dispatch(entryActions.deleteSheet(tab.id));
    },
    [dispatch],
  );

  const makeNewTabName = useCallback(
    (number) =>
      t('common.sheetTabNumber', {
        number,
      }),
    [t],
  );

  useEffect(() => {
    setSaveState('saved');
    setIsWriteDenied(false);
    setIsUnavailable(false);
  }, [id, permissions.canWrite]);

  useEffect(() => {
    if (!ownerSheet) {
      return undefined;
    }

    const prevTitle = document.title;
    document.title =
      chrome && chrome.projectName ? `${ownerSheet.name} | ${chrome.projectName}` : ownerSheet.name;

    return () => {
      document.title = prevTitle;
    };
  }, [ownerSheet, chrome]);

  const breadcrumb = useMemo(
    () => ({
      projectName: chrome ? chrome.projectName : undefined,
      projectTo: chrome ? getHomeFilterPath(Paths.SHEETS, chrome.projectId) : undefined,
      boardName: chrome ? chrome.boardName : undefined,
      boardTo: chrome
        ? getHomeFilterPath(Paths.SHEETS, chrome.projectId, chrome.boardId)
        : undefined,
      ancestors: [],
      currentName: ownerSheet ? ownerSheet.name : '',
    }),
    [chrome, ownerSheet],
  );

  const share = useMemo(
    () =>
      permissions.canManage
        ? { Step: SheetPermissionsStep, stepProps: { sheetId: ownerId } }
        : undefined,
    [permissions.canManage, ownerId],
  );

  const more = useMemo(
    () =>
      permissions.canWrite || permissions.canDelete || permissions.canManage || isGranted
        ? { Step: ActionsStep, stepProps: { sheetId: ownerId } }
        : undefined,
    [permissions, isGranted, ownerId],
  );

  if (!sheet || !ownerSheet) {
    return null;
  }

  return (
    <div className={styles.wrapper}>
      <AppTopBar
        breadcrumb={breadcrumb}
        saveState={saveState}
        saveStateTestId="sheet-save-state"
        presenceRef={setPresenceNode}
        actions={
          permissions.canRead ? (
            <AppTopBar.Button onClick={handleExportClick}>{t('action.exportCsv')}</AppTopBar.Button>
          ) : null
        }
        share={share}
        more={more}
      />
      <div className={styles.main}>
        <div className={styles.header}>
          <TitleField
            defaultValue={ownerSheet.name}
            canEdit={permissions.canWrite}
            onUpdate={handleNameUpdate}
          />
          <div className={styles.linkedCards}>
            <LinkedCards type="sheet" id={ownerId} />
          </div>
        </div>
        {/* The title and the tab bar stay while a tab loads */}
        {isLoading && (
          <div className={styles.loaderWrapper}>
            <Loader active inverted size="large" />
          </div>
        )}
        {isLoading || isUnavailable ? null : (
          <SheetGrid
            key={`${id}:${sessionIndex}:${canEdit}`}
            sheetId={id}
            data={sheet.data}
            canWrite={canEdit}
            presenceNode={presenceNode}
            onSaveStateChange={setSaveState}
            onReset={handleReset}
            onWriteDenied={handleWriteDenied}
          />
        )}
        {tabsInfo && (
          <TabBar
            tabs={tabsInfo.tabs}
            activeId={id}
            variant="sheet"
            canEdit={permissions.canWrite}
            getPath={getTabPath}
            ownerDefaultName={t('common.sheetTabNumber', { number: 1 })}
            makeNewTabName={makeNewTabName}
            deleteContent="common.areYouSureYouWantToDeleteSheetTab"
            onSelect={handleTabSelect}
            onAdd={handleTabAdd}
            onRename={handleTabRename}
            onReorder={handleTabReorder}
            onDelete={handleTabDelete}
          />
        )}
      </div>
    </div>
  );
});

SheetView.propTypes = {
  id: PropTypes.string.isRequired,
};

export default SheetView;
