/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';

import { push } from '../../../lib/redux-router';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import usePageComments from '../../../hooks/use-page-comments';
import { PageCommentStatuses, isOpenThread } from '../../../utils/page-comments';
import Paths from '../../../constants/Paths';
import PageChromeContext from '../PageChromeContext';
import PageEditor from '../PageEditor';
import PageComments from '../PageComments';
import { makeSelectPageChromeById } from '../selectors';
import TitleField from './TitleField';
import TopBar from './TopBar';

import '@diplodoc/cut-extension/runtime/styles.css'; // eslint-disable-line import/no-unresolved
import LinkedCards from '../../card-links/LinkedCards';
import TabBar from '../../tabs/TabBar';
import JumpToBottomButton from '../../common/JumpToBottomButton';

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

const getTabPath = (tabId) => Paths.PAGE.replace(':id', tabId);

// `id` is the open tab: the page itself, or one of its tab pages. The title, the meta, sharing and
// the actions are the page's, the body is the tab's.
const PageContent = React.memo(({ id, isDrawerOpened, onDrawerToggle }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectOwnerPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectTabs = useMemo(() => selectors.makeSelectTabsByPageId(), []);
  const selectPageChrome = useMemo(() => makeSelectPageChromeById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForPage(), []);

  const selectGrantedPageIds = useMemo(
    () => selectors.makeSelectCurrentUserGrantedPageIdsByProjectId(),
    [],
  );

  const page = useSelector((state) => selectPageById(state, id));
  const tabsInfo = useSelector((state) => selectTabs(state, id));
  const ownerId = tabsInfo ? tabsInfo.ownerId : id;

  const ownerPage = useSelector((state) => selectOwnerPageById(state, ownerId));
  const chrome = useSelector((state) => selectPageChrome(state, ownerId));
  const permissions = useSelector((state) => selectPermissions(state, ownerId));

  const isGranted = useSelector((state) =>
    page ? selectGrantedPageIds(state, page.projectId).includes(ownerId) : false,
  );

  const { canWrite: canEdit, canComment, canDelete, canManage } = permissions;

  const currentUserId = useSelector(selectors.selectCurrentUserId);

  const dispatch = useDispatch();
  const [t, i18n] = useTranslation();

  const [cutsTotal, setCutsTotal] = useState(0);
  const [saveState, setSaveState] = useState('saved');
  const [presenceNode, setPresenceNode] = useState(null);

  const editorRef = useRef(null);
  const scrollerRef = useRef(null);

  const { comments, threads, usersById, createComment, updateComment, deleteComment } =
    usePageComments(id);

  const [isCommentsOpened, setIsCommentsOpened] = useState(false);
  const [activeCommentId, setActiveCommentId] = useState(null);
  const [selection, setSelection] = useState(null); // text selected in the editor
  const [draft, setDraft] = useState(null); // { quotedText, anchor } of a comment being written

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
        entryActions.updatePage(ownerId, {
          name,
        }),
      );
    },
    [ownerId, dispatch],
  );

  const handleTabSelect = useCallback(
    (tabId) => {
      if (tabId !== id) {
        dispatch(push(Paths.PAGE.replace(':id', tabId)));
      }
    },
    [id, dispatch],
  );

  const handleTabAdd = useCallback(
    ({ name, position }) => {
      dispatch(
        entryActions.createPage(page.projectId, {
          name,
          position,
          parentId: ownerId,
          isTab: true,
        }),
      );
    },
    [page, ownerId, dispatch],
  );

  const handleTabRename = useCallback(
    (tab, name) => {
      dispatch(entryActions.updatePage(tab.id, tab.isOwner ? { tabName: name } : { name }));
    },
    [dispatch],
  );

  const handleTabMove = useCallback(
    (tab, position) => {
      dispatch(
        entryActions.updatePage(tab.id, {
          position,
        }),
      );
    },
    [dispatch],
  );

  const handleTabDelete = useCallback(
    (tab) => {
      dispatch(entryActions.deletePage(tab.id));
    },
    [dispatch],
  );

  const makeNewTabName = useCallback(
    (number) =>
      t('common.tabNumber', {
        number,
      }),
    [t],
  );

  const handleExpandAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(true);
  }, []);

  const handleCollapseAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(false);
  }, []);

  const handleCommentsToggle = useCallback(() => {
    setIsCommentsOpened((prevIsOpened) => !prevIsOpened);
  }, []);

  const handleCommentsClose = useCallback(() => {
    setIsCommentsOpened(false);
    setDraft(null);
  }, []);

  const handleCommentClick = useCallback((commentId) => {
    setActiveCommentId(commentId);
    setIsCommentsOpened(true);
  }, []);

  const handleThreadActivate = useCallback(
    (commentId) => {
      setActiveCommentId(commentId);

      const thread = threads.find((item) => item.id === commentId);

      if (thread && editorRef.current) {
        editorRef.current.scrollToComment(thread);
      }
    },
    [threads],
  );

  const handleAddCommentClick = useCallback(() => {
    const selectedText = editorRef.current && editorRef.current.getSelectionAnchor();

    setSelection(null);

    if (selectedText) {
      setDraft(selectedText);
      setIsCommentsOpened(true);
    }
  }, []);

  // The handlers below resolve to false when the request failed, so the writer keeps their text
  const handleCommentCreate = useCallback(
    async (data) => {
      try {
        const comment = await createComment({
          ...data,
          quotedText: draft.quotedText,
          anchor: draft.anchor,
        });

        setDraft(null);
        setActiveCommentId(comment.id);
      } catch {
        return false;
      }

      return true;
    },
    [draft, createComment],
  );

  const handleCommentReply = useCallback(
    async (parentId, body) => {
      try {
        await createComment({ parentId, body });
      } catch {
        return false;
      }

      return true;
    },
    [createComment],
  );

  const handleCommentStatusChange = useCallback(
    async (commentId, status) => {
      try {
        await updateComment(commentId, { status });
      } catch {
        /* empty: the thread keeps its status */
      }
    },
    [updateComment],
  );

  const handleSuggestionApply = useCallback(
    async (thread) => {
      const result = editorRef.current ? editorRef.current.applySuggestion(thread) : 'missing';

      if (result !== 'ok') {
        // eslint-disable-next-line no-alert
        window.alert(t('common.suggestionTextChanged'));
        return;
      }

      await handleCommentStatusChange(thread.id, PageCommentStatuses.APPLIED);
    },
    [t, handleCommentStatusChange],
  );

  const handleCommentDelete = useCallback(
    async (commentId) => {
      try {
        await deleteComment(commentId);
      } catch {
        /* empty: the comment stays */
      }
    },
    [deleteComment],
  );

  useEffect(() => {
    setCutsTotal(0);
    setSaveState('saved');
    setActiveCommentId(null);
    setSelection(null);
    setDraft(null);
  }, [id]);

  const chromeContextValue = useMemo(
    () => ({
      presenceNode,
      onSaveStateChange: setSaveState,
    }),
    [presenceNode],
  );

  if (!page || !ownerPage) {
    return null;
  }

  const isTabbed = !!tabsInfo && tabsInfo.tabs.length > 1;

  const openThreadsCount = threads.filter(isOpenThread).length;
  const isCommentsAvailable = canComment || threads.length > 0;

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
          pageId={ownerId}
          pageName={ownerPage.name}
          projectId={chrome ? chrome.projectId : undefined}
          projectName={chrome ? chrome.projectName : undefined}
          boardId={chrome ? chrome.boardId : undefined}
          boardName={chrome ? chrome.boardName : undefined}
          ancestors={chrome ? chrome.ancestors : []}
          saveState={saveState}
          cutsTotal={cutsTotal}
          canManage={canManage}
          canOpenActions={canEdit || canDelete || canManage || isGranted}
          isDrawerOpened={isDrawerOpened}
          commentsCount={openThreadsCount}
          isCommentsAvailable={isCommentsAvailable}
          isCommentsOpened={isCommentsOpened}
          presenceRef={setPresenceNode}
          onCommentsToggle={handleCommentsToggle}
          onDrawerToggle={onDrawerToggle}
          onExpandAll={handleExpandAllClick}
          onCollapseAll={handleCollapseAllClick}
        />
        <div className={styles.main}>
          <div className={styles.scrollArea}>
            <div ref={scrollerRef} className={styles.scroll}>
              <article className={styles.article}>
                <TitleField
                  defaultValue={ownerPage.name}
                  canEdit={canEdit}
                  onUpdate={handleNameUpdate}
                />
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
                  <LinkedCards type="page" id={ownerId} />
                </div>
                {tabsInfo && (
                  <TabBar
                    tabs={tabsInfo.tabs}
                    activeId={id}
                    variant="page"
                    canEdit={canEdit}
                    getPath={getTabPath}
                    ownerDefaultName={t('common.mainTab')}
                    makeNewTabName={makeNewTabName}
                    deleteContent="common.areYouSureYouWantToDeletePageTab"
                    onSelect={handleTabSelect}
                    onAdd={handleTabAdd}
                    onRename={handleTabRename}
                    onMove={handleTabMove}
                    onDelete={handleTabDelete}
                  />
                )}
                <div className={classNames(styles.divider, isTabbed && styles.dividerTabbed)} />
                <div className={styles.body}>
                  {/* The title and the tab bar stay while a tab loads */}
                  {isLoading ? (
                    <div className={styles.loaderWrapper}>
                      <Loader active inverted size="large" />
                    </div>
                  ) : (
                    <PageEditor
                      ref={editorRef}
                      pageId={id}
                      content={page.content}
                      canWrite={canEdit}
                      comments={comments}
                      activeCommentId={activeCommentId}
                      onCutsChange={setCutsTotal}
                      onCommentClick={handleCommentClick}
                      onSelectionChange={setSelection}
                    />
                  )}
                </div>
              </article>
            </div>
            <JumpToBottomButton scrollerRef={scrollerRef} />
          </div>
          {isCommentsOpened && isCommentsAvailable && (
            <PageComments
              threads={threads}
              usersById={usersById}
              currentUserId={currentUserId}
              draft={draft}
              activeId={activeCommentId}
              canComment={!!canComment}
              canResolve={!!canEdit}
              onActivate={handleThreadActivate}
              onCreate={handleCommentCreate}
              onDraftCancel={() => setDraft(null)}
              onReply={handleCommentReply}
              onStatusChange={handleCommentStatusChange}
              onApply={handleSuggestionApply}
              onDelete={handleCommentDelete}
              onClose={handleCommentsClose}
            />
          )}
        </div>
        {canComment && selection && !draft && (
          <button
            type="button"
            data-testid="page-comment-add"
            className={styles.addComment}
            style={{
              top: selection.rect.bottom + 8,
              left: Math.max(8, Math.min(selection.rect.right, window.innerWidth - 120)),
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleAddCommentClick}
          >
            {t('common.comment')}
          </button>
        )}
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
