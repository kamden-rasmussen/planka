/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../selectors';
import actions from '../actions';
import entryActions from '../entry-actions';
import api from '../api';
import Config from '../constants/Config';
import Paths from '../constants/Paths';
import usePageComments from '../hooks/use-page-comments';
import useCommentActions from '../hooks/use-comment-actions';
import { isOpenThread } from '../utils/page-comments';
import PageComments from '../components/pages/PageComments';
import TabBar from '../components/tabs/TabBar';
import { getAuthHeaders } from './credential';
import { parseReferencePath } from './reference';
import { getCaretScrollDelta } from './layout';
import { LoadStatuses, getBanner, getLoadErrorStatus, getPageStatus, getSaveStatus } from './state';
import EmbedEditor from './EmbedEditor';
import Toolbar from './Toolbar';

import styles from './Embed.module.scss';

// A tab left with unsaved changes is kept (hidden) until they are saved
const RETAINED_SAVE_TIMEOUT = 30000;
const RETAINED_RETRY_DELAY = 2000;
const BACKGROUND_SAVE_TIMEOUT = 5000;

const sleep = (delay) =>
  new Promise((resolve) => {
    setTimeout(resolve, delay);
  });

const getTabPath = (tabId) => Paths.PAGE.replace(':id', tabId);

const blurActiveElement = () => {
  if (document.activeElement) {
    document.activeElement.blur();
  }
};

/*
 * The page: tabs, editor, comments and toolbar. `handlesRef` gets `save(deadline)` and `leave()`
 * over all open sessions, for the close message of the app.
 */
const EmbedPage = React.memo(
  ({ initialPageId, bridge, handlesRef, isOnline, viewportHeight, onStatus, onLost }) => {
    const [activeId, setActiveId] = useState(initialPageId);
    const [retainedIds, setRetainedIds] = useState([]);
    const [cutsById, setCutsById] = useState({});
    const [saveState, setSaveState] = useState('saved');
    const [presenceNode, setPresenceNode] = useState(null);
    const [hasLostChanges, setHasLostChanges] = useState(false);
    const [hasUnsentChanges, setHasUnsentChanges] = useState(false);
    const [isCommentsOpened, setIsCommentsOpened] = useState(false);
    const [activeCommentId, setActiveCommentId] = useState(null);
    const [draft, setDraft] = useState(null);
    const [notice, setNotice] = useState(null);

    const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
    const selectOwnerPageById = useMemo(() => selectors.makeSelectPageById(), []);
    const selectTabs = useMemo(() => selectors.makeSelectTabsByPageId(), []);
    const selectPermissions = useMemo(
      () => selectors.makeSelectCurrentUserPermissionsForPage(),
      [],
    );

    const page = useSelector((state) => selectPageById(state, activeId));
    const tabsInfo = useSelector((state) => selectTabs(state, activeId));

    // The page the tabs belong to, remembered for when the shown tab is deleted
    const ownerIdRef = useRef(initialPageId);

    if (tabsInfo) {
      ownerIdRef.current = tabsInfo.ownerId;
    }

    const ownerId = ownerIdRef.current;

    const ownerPage = useSelector((state) => selectOwnerPageById(state, ownerId));
    const permissions = useSelector((state) => selectPermissions(state, ownerId));
    const currentUserId = useSelector(selectors.selectCurrentUserId);
    const isDisconnected = useSelector(selectors.selectIsSocketDisconnected) || !isOnline;

    const { canRead, canWrite, canComment } = permissions;

    const store = useStore();
    const dispatch = useDispatch();
    const [t] = useTranslation();

    const activeIdRef = useRef(activeId);
    activeIdRef.current = activeId;

    const editorRefs = useRef(new Map());
    const editorRef = useRef(null); // the shown editor
    const scrollRef = useRef(null);
    const isReadyPostedRef = useRef(false);

    const getHeaders = useCallback(
      () => getAuthHeaders(selectors.selectAccessToken(store.getState())),
      [store],
    );

    const getSession = useCallback(() => {
      const editor = editorRefs.current.get(activeIdRef.current);
      return editor ? editor.getSession() : null;
    }, []);

    const handleEditorRef = useCallback((pageId, element) => {
      if (element) {
        editorRefs.current.set(pageId, element);
      } else {
        editorRefs.current.delete(pageId);
      }

      editorRef.current = editorRefs.current.get(activeIdRef.current) || null;
    }, []);

    editorRef.current = editorRefs.current.get(activeId) || null;

    const getSessions = useCallback(
      () => [...editorRefs.current.values()].map((editor) => editor.getSession()).filter(Boolean),
      [],
    );

    useEffect(() => {
      const handles = handlesRef;

      handles.current = {
        async save(deadline) {
          const results = await Promise.all(getSessions().map((session) => session.save(deadline)));
          return results.every(Boolean);
        },
        leave: () => Promise.all(getSessions().map((session) => session.leave())),
        hasUnsentEdits: () => getSessions().some((session) => session.hasUnsentEdits()),
        // Takes in what the DOM has that the editor has not seen yet
        flush: () => {
          getSessions().forEach((session) => {
            const view = session.getView();

            if (view && view.domObserver) {
              view.domObserver.flush();
            }
          });
        },
      };

      return () => {
        handles.current = null;
      };
    }, [handlesRef, getSessions]);

    // Fetches the shown page again; a page that is gone is removed
    const refetch = useCallback(
      async (pageId) => {
        try {
          const { item, included } = await api.getPage(pageId, getHeaders());

          dispatch(actions.fetchPage.success(item, included.pagePermissions, included.users));
        } catch (error) {
          const status = getLoadErrorStatus(error);

          if (status === LoadStatuses.NOT_FOUND) {
            dispatch(actions.fetchPage.failure(pageId, error, true));
          } else if (status === LoadStatuses.UNAUTHORIZED) {
            onStatus(status);
          }
        }
      },
      [dispatch, getHeaders, onStatus],
    );

    const showTab = useCallback(
      (tabId, { isPreviousKept = true } = {}) => {
        const prevId = activeIdRef.current;

        if (tabId === prevId) {
          return;
        }

        blurActiveElement();

        setRetainedIds((ids) => [
          ...ids.filter((id) => id !== tabId && id !== prevId),
          ...(isPreviousKept ? [prevId] : []),
        ]);

        activeIdRef.current = tabId;
        setActiveId(tabId);
        setActiveCommentId(null);
        setDraft(null);
        setSaveState('saved');
        bridge.post({ type: 'page', pageId: tabId });
        refetch(tabId);
      },
      [bridge, refetch],
    );

    // Drop the hidden editors once saved
    const savingIdsRef = useRef(new Set());

    useEffect(() => {
      retainedIds.forEach(async (pageId) => {
        if (savingIdsRef.current.has(pageId)) {
          return;
        }

        savingIdsRef.current.add(pageId);

        for (;;) {
          const editor = editorRefs.current.get(pageId);
          const session = editor && editor.getSession();

          // eslint-disable-next-line no-await-in-loop
          const isSaved = !session || (await session.save(Date.now() + RETAINED_SAVE_TIMEOUT));

          if (activeIdRef.current === pageId || !editorRefs.current.has(pageId)) {
            break;
          }

          if (isSaved) {
            setRetainedIds((ids) => ids.filter((id) => id !== pageId));
            break;
          }

          // eslint-disable-next-line no-await-in-loop
          await sleep(RETAINED_RETRY_DELAY);
        }

        savingIdsRef.current.delete(pageId);
      });
    }, [retainedIds]);

    // The shown page (or tab) is gone, or cannot be read any more
    useEffect(() => {
      const status = getPageStatus({ hasPage: !!page, canRead });

      if (status === LoadStatuses.LOADED) {
        return;
      }

      if (!page && activeId !== ownerId && ownerPage) {
        showTab(ownerId, { isPreviousKept: false });
      } else {
        onStatus(status);
      }
    }, [page, canRead, activeId, ownerId, ownerPage, showTab, onStatus]);

    const wasDisconnectedRef = useRef(false);

    useEffect(() => {
      if (wasDisconnectedRef.current && !isDisconnected) {
        refetch(activeIdRef.current);
      }

      wasDisconnectedRef.current = isDisconnected;
    }, [isDisconnected, refetch]);

    // Backgrounding: send what there is now. Coming back: the connection may be dead without the
    // socket having noticed, so join again (which only sends and receives what is missing).
    useEffect(() => {
      const resume = () => {
        getSessions().forEach((session) => session.rejoin());
        refetch(activeIdRef.current);
      };

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          getSessions().forEach((session) => session.save(Date.now() + BACKGROUND_SAVE_TIMEOUT));
        } else {
          resume();
        }
      };

      const handlePageShow = (event) => {
        if (event.persisted) {
          resume();
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('pageshow', handlePageShow);

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pageshow', handlePageShow);
      };
    }, [getSessions, refetch]);

    // Whether something is waiting to be sent, for the status while disconnected
    useEffect(() => {
      if (!isDisconnected) {
        setHasUnsentChanges(false);
        return undefined;
      }

      const check = () => {
        setHasUnsentChanges(getSessions().some((session) => session.hasUnsentChanges()));
      };

      check();
      const interval = setInterval(check, 500);

      return () => {
        clearInterval(interval);
      };
    }, [isDisconnected, getSessions]);

    // Keep the caret above the keyboard and inside the editor area
    const scrollCaretIntoView = useCallback(() => {
      const session = getSession();
      const view = session && session.getView();

      if (!view || !scrollRef.current || !view.hasFocus()) {
        return;
      }

      const delta = getCaretScrollDelta(
        view.coordsAtPos(view.state.selection.head),
        scrollRef.current.getBoundingClientRect(),
      );

      if (delta) {
        scrollRef.current.scrollTop += delta;
      }
    }, [getSession]);

    useEffect(() => {
      let frame = null;

      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(scrollCaretIntoView);
      };

      schedule();
      document.addEventListener('selectionchange', schedule);

      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener('selectionchange', schedule);
      };
    }, [viewportHeight, scrollCaretIntoView]);

    const handleSynced = useCallback(
      (pageId, { canWrite: isWritable }) => {
        if (!isReadyPostedRef.current && pageId === activeIdRef.current) {
          isReadyPostedRef.current = true;
          bridge.post({ type: 'ready', pageId, canWrite: isWritable });
        }
      },
      [bridge],
    );

    const handleCutsChange = useCallback((pageId, total) => {
      setCutsById((prevCutsById) => ({ ...prevCutsById, [pageId]: total }));
    }, []);

    const handleWriteLost = useCallback(() => {
      onLost();
      setHasLostChanges(true);
    }, [onLost]);

    // The collab server does not know the page (any more)
    const handleUnavailable = useCallback(
      (pageId) => {
        refetch(pageId);
      },
      [refetch],
    );

    const handleReferenceOpen = useCallback(
      (path) => {
        const reference = parseReferencePath(path, Config.BASE_PATH);

        if (!reference) {
          return;
        }

        if (bridge.isInApp()) {
          blurActiveElement();
          bridge.post({ type: 'open', ...reference });
        } else {
          window.open(path, '_blank', 'noopener');
        }
      },
      [bridge],
    );

    // Links outside of the editor itself (the markdown shown to readers, comments)
    const handleClick = useCallback(
      (event) => {
        const element = event.target.closest('a[href]');

        if (!element || element.closest('.ProseMirror')) {
          return;
        }

        const path = element.getAttribute('href');

        if (parseReferencePath(path, Config.BASE_PATH)) {
          event.preventDefault();
          handleReferenceOpen(path);
        }
      },
      [handleReferenceOpen],
    );

    const handleTabAdd = useCallback(
      async ({ name, position }) => {
        try {
          const { item } = await api.createPage(
            ownerPage.projectId,
            { name, position, parentId: ownerId, isTab: true },
            getHeaders(),
          );

          dispatch(actions.handlePageCreate(item));
          showTab(item.id);
        } catch {
          setNotice(t('common.embedTabFailed'));
        }
      },
      [ownerPage, ownerId, getHeaders, dispatch, showTab, t],
    );

    const handleTabRename = useCallback(
      (tab, name) => {
        dispatch(entryActions.updatePage(tab.id, tab.isOwner ? { tabName: name } : { name }));
      },
      [dispatch],
    );

    const handleTabMove = useCallback(
      (tab, position) => {
        dispatch(entryActions.updatePage(tab.id, { position }));
      },
      [dispatch],
    );

    const handleTabDelete = useCallback(
      (tab) => {
        if (tab.id === activeIdRef.current) {
          showTab(ownerId, { isPreviousKept: false });
        }

        setRetainedIds((ids) => ids.filter((id) => id !== tab.id));
        dispatch(entryActions.deletePage(tab.id));
      },
      [ownerId, showTab, dispatch],
    );

    const makeNewTabName = useCallback((number) => t('common.tabNumber', { number }), [t]);

    // Comments

    const { comments, threads, usersById, createComment, updateComment, deleteComment } =
      usePageComments(activeId);

    const openComments = useCallback(() => {
      blurActiveElement();
      setIsCommentsOpened(true);
    }, []);

    const handleCommentsClose = useCallback(() => {
      blurActiveElement();
      setIsCommentsOpened(false);
      setDraft(null);
    }, []);

    const handleCommentClick = useCallback(
      (commentId) => {
        setActiveCommentId(commentId);
        openComments();
      },
      [openComments],
    );

    const handleCommentTool = useCallback(() => {
      const selected = editorRef.current && editorRef.current.getSelectionAnchor();

      if (selected) {
        setDraft(selected);
      }

      openComments();
    }, [openComments]);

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

    const handleCommentCreated = useCallback((comment) => {
      blurActiveElement();
      setDraft(null);
      setActiveCommentId(comment.id);
    }, []);

    const handleSuggestionStale = useCallback(() => {
      setNotice(t('common.suggestionTextChanged'));
    }, [t]);

    const commentActions = useCommentActions({
      editorRef,
      draft,
      createComment,
      updateComment,
      deleteComment,
      onCreated: handleCommentCreated,
      onSuggestionStale: handleSuggestionStale,
    });

    const handleDraftCancel = useCallback(() => {
      setDraft(null);
    }, []);

    const handleExpandAll = useCallback(() => {
      editorRef.current.setAllCutsOpen(true);
    }, []);

    const handleCollapseAll = useCallback(() => {
      editorRef.current.setAllCutsOpen(false);
    }, []);

    if (!page || !ownerPage) {
      return null;
    }

    const banner = getBanner({ isDisconnected, canWrite, hasLostChanges });
    const saveStatus = getSaveStatus({
      isDisconnected,
      hasUnsentChanges,
      saveState,
    });
    const isCommentsAvailable = canComment || threads.length > 0;
    const openThreadsCount = threads.filter(isOpenThread).length;

    const tabBar = tabsInfo && (
      <TabBar
        isButtonTabs
        tabs={tabsInfo.tabs}
        activeId={activeId}
        variant="page"
        canEdit={canWrite}
        getPath={getTabPath}
        ownerDefaultName={t('common.mainTab')}
        makeNewTabName={makeNewTabName}
        deleteContent="common.areYouSureYouWantToDeletePageTab"
        onSelect={showTab}
        onAdd={handleTabAdd}
        onRename={handleTabRename}
        onMove={handleTabMove}
        onDelete={handleTabDelete}
      />
    );

    const tabIds = tabsInfo ? tabsInfo.tabs.map((tab) => tab.id) : [];

    const mountedIds = [
      activeId,
      ...retainedIds.filter((id) => id !== activeId && tabIds.includes(id)),
    ].sort();

    return (
      <div
        className={styles.page}
        style={{
          '--pg-item-one': JSON.stringify(t('common.item')),
          '--pg-item-other': JSON.stringify(t('common.items')),
        }}
      >
        <div className={styles.status}>
          <span
            className={styles.saveStatus}
            data-testid="embed-save-status"
            data-status={saveStatus}
            aria-live="polite"
          >
            {canWrite && t(`common.embedStatus_${saveStatus}`)}
          </span>
          <div ref={setPresenceNode} className={styles.presence} />
          {isCommentsAvailable && (
            <button
              type="button"
              className={styles.commentsButton}
              aria-pressed={isCommentsOpened}
              data-testid="embed-comments-toggle"
              onClick={isCommentsOpened ? handleCommentsClose : openComments}
            >
              {openThreadsCount > 0
                ? `${t('common.comments')} (${openThreadsCount})`
                : t('common.comments')}
            </button>
          )}
        </div>
        {banner && (
          <div
            className={classNames(styles.banner, banner !== 'viewOnly' && styles.bannerWarning)}
            role="status"
            data-testid="embed-banner"
            data-banner={banner}
          >
            {t(`common.embedBanner_${banner}`)}
          </div>
        )}
        {notice && (
          <button
            type="button"
            className={classNames(styles.banner, styles.bannerWarning)}
            onClick={() => setNotice(null)}
          >
            {notice}
          </button>
        )}
        <div className={styles.main}>
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
          <div className={styles.column} onClick={handleClick}>
            {/* One place for both of its looks: it must not remount when a first tab is added */}
            <div className={styles.tabs}>{tabBar}</div>
            <div ref={scrollRef} className={styles.scroll} data-testid="embed-scroll">
              {mountedIds.map((pageId) => (
                <EmbedEditor
                  key={pageId}
                  pageId={pageId}
                  isShown={pageId === activeId}
                  canWrite={canWrite}
                  comments={comments}
                  activeCommentId={activeCommentId}
                  presenceNode={presenceNode}
                  onRef={handleEditorRef}
                  onSaveStateChange={setSaveState}
                  onSynced={handleSynced}
                  onCutsChange={handleCutsChange}
                  onCommentClick={handleCommentClick}
                  onReferenceOpen={handleReferenceOpen}
                  onWriteLost={handleWriteLost}
                  onUnavailable={handleUnavailable}
                  onLost={onLost}
                />
              ))}
            </div>
          </div>
          {isCommentsOpened && isCommentsAvailable && (
            <div className={styles.comments} data-testid="embed-comments">
              <PageComments
                threads={threads}
                usersById={usersById}
                currentUserId={currentUserId}
                draft={draft}
                activeId={activeCommentId}
                canComment={!!canComment}
                canResolve={!!canWrite}
                onActivate={handleThreadActivate}
                onCreate={commentActions.handleCreate}
                onDraftCancel={handleDraftCancel}
                onReply={commentActions.handleReply}
                onStatusChange={commentActions.handleStatusChange}
                onApply={commentActions.handleApply}
                onDelete={commentActions.handleDelete}
                onClose={handleCommentsClose}
              />
            </div>
          )}
        </div>
        <div className={classNames(isCommentsOpened && styles.toolbarCovered)}>
          <Toolbar
            key={activeId}
            getSession={getSession}
            canWrite={canWrite}
            canComment={!!canComment}
            hasSections={(cutsById[activeId] || 0) > 0}
            onComment={handleCommentTool}
            onExpandAll={handleExpandAll}
            onCollapseAll={handleCollapseAll}
          />
        </div>
      </div>
    );
  },
);

EmbedPage.propTypes = {
  initialPageId: PropTypes.string.isRequired,
  bridge: PropTypes.shape({
    post: PropTypes.func.isRequired,
    isInApp: PropTypes.func.isRequired,
  }).isRequired,
  handlesRef: PropTypes.shape({ current: PropTypes.object }).isRequired, // eslint-disable-line react/forbid-prop-types
  isOnline: PropTypes.bool.isRequired,
  viewportHeight: PropTypes.number.isRequired,
  onStatus: PropTypes.func.isRequired,
  onLost: PropTypes.func.isRequired,
};

export default EmbedPage;
