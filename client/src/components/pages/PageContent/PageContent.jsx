/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import PageChromeContext from '../PageChromeContext';
import PageEditor from '../PageEditor';
import { makeSelectPageChromeById } from '../selectors';
import TitleField from './TitleField';
import TopBar from './TopBar';

import '@diplodoc/cut-extension/runtime/styles.css'; // eslint-disable-line import/no-unresolved
import LinkedCards from '../../card-links/LinkedCards';

import styles from './PageContent.module.scss';

const formatRelativeTime = (date, language, t) => {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);

  if (Math.abs(seconds) < 60) {
    return t('common.justNow');
  }

  const formatter = new Intl.RelativeTimeFormat(language, {
    numeric: 'auto',
  });

  const units = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];

  const [unit, size] = units.find(([, unitSize]) => Math.abs(seconds) >= unitSize);
  return formatter.format(Math.round(seconds / size), unit);
};

const PageContent = React.memo(({ id, isDrawerOpened, onDrawerToggle }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectPageChrome = useMemo(() => makeSelectPageChromeById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForPage(), []);

  const selectGrantedPageIds = useMemo(
    () => selectors.makeSelectCurrentUserGrantedPageIdsByProjectId(),
    [],
  );

  const page = useSelector((state) => selectPageById(state, id));
  const chrome = useSelector((state) => selectPageChrome(state, id));
  const permissions = useSelector((state) => selectPermissions(state, id));

  const isGranted = useSelector((state) =>
    page ? selectGrantedPageIds(state, page.projectId).includes(id) : false,
  );

  const { canWrite: canEdit, canDelete, canManage } = permissions;

  const dispatch = useDispatch();
  const [t, i18n] = useTranslation();

  const [cutsTotal, setCutsTotal] = useState(0);
  const [saveState, setSaveState] = useState('saved');
  const [presenceNode, setPresenceNode] = useState(null);

  const editorRef = useRef(null);

  const isFetching = !!page && !!page.isFetching;
  const isPersisted = !!page && page.isPersisted;

  // A refetch (after a reconnect) must not unmount the editor: its session may hold changes the
  // server does not have yet. The loader is only for the first load of the page.
  const loadedPageIdRef = useRef(null);

  if (isPersisted && !isFetching) {
    loadedPageIdRef.current = id;
  }

  const isLoading = !isPersisted || (isFetching && loadedPageIdRef.current !== id);

  const handleNameUpdate = useCallback(
    (name) => {
      dispatch(
        entryActions.updatePage(id, {
          name,
        }),
      );
    },
    [id, dispatch],
  );

  const handleExpandAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(true);
  }, []);

  const handleCollapseAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(false);
  }, []);

  useEffect(() => {
    setCutsTotal(0);
    setSaveState('saved');
  }, [id]);

  const chromeContextValue = useMemo(
    () => ({
      presenceNode,
      onSaveStateChange: setSaveState,
    }),
    [presenceNode],
  );

  if (!page) {
    return null;
  }

  if (isLoading) {
    return (
      <div className={styles.loaderWrapper}>
        <Loader active inverted size="large" />
      </div>
    );
  }

  const editedAt = page.updatedAt ? new Date(page.updatedAt) : null;

  let editedText = null;

  if (editedAt && !Number.isNaN(editedAt.getTime())) {
    const when = formatRelativeTime(editedAt, i18n.language, t);

    editedText =
      chrome && chrome.editorName
        ? t('common.editedBy', {
            when,
            name: chrome.editorName,
          })
        : t('common.edited', {
            when,
          });
  }

  return (
    <PageChromeContext.Provider value={chromeContextValue}>
      <div
        className={styles.wrapper}
        style={{
          '--pg-item-one': JSON.stringify(t('common.item')),
          '--pg-item-other': JSON.stringify(t('common.items')),
        }}
      >
        <TopBar
          pageId={id}
          pageName={page.name}
          projectName={chrome ? chrome.projectName : undefined}
          boardName={chrome ? chrome.boardName : undefined}
          ancestors={chrome ? chrome.ancestors : []}
          saveState={saveState}
          cutsTotal={cutsTotal}
          canManage={canManage}
          canOpenActions={canEdit || canDelete || canManage || isGranted}
          isDrawerOpened={isDrawerOpened}
          presenceRef={setPresenceNode}
          onDrawerToggle={onDrawerToggle}
          onExpandAll={handleExpandAllClick}
          onCollapseAll={handleCollapseAllClick}
        />
        <div className={styles.scroll}>
          <article className={styles.article}>
            <TitleField defaultValue={page.name} canEdit={canEdit} onUpdate={handleNameUpdate} />
            <div className={styles.meta}>
              <span>
                {t('common.board')}: {(chrome && chrome.boardName) || t('common.general')}
              </span>
              {chrome && chrome.ownerName && (
                <span>
                  {t('common.owner')}: {chrome.ownerName}
                </span>
              )}
              {editedText && <span>{editedText}</span>}
              <LinkedCards type="page" id={id} />
            </div>
            <div className={styles.divider} />
            <div className={styles.body}>
              <PageEditor
                ref={editorRef}
                pageId={id}
                content={page.content}
                canWrite={canEdit}
                onCutsChange={setCutsTotal}
              />
            </div>
          </article>
        </div>
      </div>
    </PageChromeContext.Provider>
  );
});

PageContent.propTypes = {
  id: PropTypes.string.isRequired,
  isDrawerOpened: PropTypes.bool.isRequired,
  onDrawerToggle: PropTypes.func.isRequired,
};

export default PageContent;
