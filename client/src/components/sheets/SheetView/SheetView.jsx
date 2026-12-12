/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import { downloadSheetCsv } from '../../../utils/sheet-export';
import AppTopBar from '../../common/AppTopBar';
import SheetPermissionsStep from '../../sheet-permissions/SheetPermissionsStep';
import TitleField from '../../pages/PageContent/TitleField';
import SheetGrid from '../SheetGrid';
import ActionsStep from './ActionsStep';

import LinkedCards from '../../card-links/LinkedCards';

import styles from './SheetView.module.scss';

const SheetView = React.memo(({ id }) => {
  const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
  const selectChrome = useMemo(() => selectors.makeSelectSheetChromeById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForSheet(), []);
  const selectIsGranted = useMemo(() => selectors.makeSelectIsSheetGrantedToCurrentUser(), []);

  const sheet = useSelector((state) => selectSheetById(state, id));
  const chrome = useSelector((state) => selectChrome(state, id));
  const permissions = useSelector((state) => selectPermissions(state, id));
  const isGranted = useSelector((state) => selectIsGranted(state, id));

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
      dispatch(entryActions.updateSheet(id, { name }));
    },
    [id, dispatch],
  );

  const handleExportClick = useCallback(() => {
    downloadSheetCsv(
      id,
      selectors.selectAccessToken(store.getState()),
      (sheet && sheet.name) || 'sheet',
    ).catch(() => {});
  }, [id, sheet, store]);

  useEffect(() => {
    setSaveState('saved');
    setIsWriteDenied(false);
    setIsUnavailable(false);
  }, [id, permissions.canWrite]);

  useEffect(() => {
    if (!sheet) {
      return undefined;
    }

    const prevTitle = document.title;
    document.title =
      chrome && chrome.projectName ? `${sheet.name} | ${chrome.projectName}` : sheet.name;

    return () => {
      document.title = prevTitle;
    };
  }, [sheet, chrome]);

  const breadcrumb = useMemo(
    () => ({
      projectName: chrome ? chrome.projectName : undefined,
      boardName: chrome ? chrome.boardName : undefined,
      ancestors: [],
      currentName: sheet ? sheet.name : '',
    }),
    [chrome, sheet],
  );

  const share = useMemo(
    () =>
      permissions.canManage
        ? { Step: SheetPermissionsStep, stepProps: { sheetId: id } }
        : undefined,
    [permissions.canManage, id],
  );

  const more = useMemo(
    () =>
      permissions.canWrite || permissions.canDelete || permissions.canManage || isGranted
        ? { Step: ActionsStep, stepProps: { sheetId: id } }
        : undefined,
    [permissions, isGranted, id],
  );

  if (!sheet) {
    return null;
  }

  if (isLoading) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.loaderWrapper}>
          <Loader active inverted size="large" />
        </div>
      </div>
    );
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
            defaultValue={sheet.name}
            canEdit={permissions.canWrite}
            onUpdate={handleNameUpdate}
          />
          <div className={styles.linkedCards}>
            <LinkedCards type="sheet" id={id} />
          </div>
        </div>
        {isUnavailable ? null : (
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
      </div>
    </div>
  );
});

SheetView.propTypes = {
  id: PropTypes.string.isRequired,
};

export default SheetView;
