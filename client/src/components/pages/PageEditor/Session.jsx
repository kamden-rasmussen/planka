/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';
import { yUndoPluginKey } from 'y-prosemirror';
import { MarkdownEditorView, useMarkdownEditor } from '@gravity-ui/markdown-editor';

import { push } from '../../../lib/redux-router';

import selectors from '../../../selectors';
import Config from '../../../constants/Config';
import entryActions from '../../../entry-actions';
import actions from '../../../actions';
import api from '../../../api';
import { getAuthHeaders } from '../../../embed/credential';
import PageCollabProvider from '../../../utils/page-collab-provider';
import Markdown from '../../common/Markdown';
import Presence from './Presence';
import {
  applySuggestion,
  getSelectionAnchor,
  refreshComments,
  scrollToComment,
} from './comment-plugin';
import { createCollabExtension, historyOptions, refreshEditable } from './collab-extension';
import { applyEditorOpenCuts, isSameCuts, setAllEditorCutsOpen } from './cut-state-plugin';
import { createToolbars, getToolbarState, runToolbarAction } from './toolbar-preset';
import { insertReference } from './reference-plugin';
import ReferencePicker from './ReferencePicker';
import { getUserColor } from './user-color';
import { safeLinksExtension } from '../../../utils/safe-links';

import styles from './PageEditor.module.scss';

const FRAGMENT_NAME = 'prosemirror';
const SNAPSHOT_DELAY = 3000;
const MAX_CONTENT_LENGTH = 1048576;
const SAVE_POLL_DELAY = 100;

const sleep = (delay) =>
  new Promise((resolve) => {
    setTimeout(resolve, delay);
  });

const encodeSnapshot = (doc) => {
  const bytes = Y.encodeSnapshot(Y.snapshot(doc));
  let binary = '';

  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return window.btoa(binary);
};

const fileToBase64Data = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
  });

const fileUploadHandler = async (file) => ({
  url: await fileToBase64Data(file),
});

// One co-editing session: a Yjs document, its provider and the editor bound to it
const Session = React.forwardRef(
  (
    {
      pageId,
      content,
      canWrite,
      comments,
      activeCommentId,
      onCutsChange,
      onCommentClick,
      onSelectionChange,
      onReset,
      onWriteDenied,
      isBare,
      onSynced,
      onReferenceOpen,
      onUnsentDropped,
      isAway,
      placeholder,
    },
    ref,
  ) => {
    const currentUser = useSelector(selectors.selectCurrentUser);
    const store = useStore();
    const dispatch = useDispatch();
    const [t] = useTranslation();

    // The "/card" or "/board" being completed: { type, rect }
    const [reference, setReference] = useState(null);

    const [isSynced, setIsSynced] = useState(false);
    const [isEmpty, setIsEmpty] = useState(true);

    const contentRef = useRef(content);
    contentRef.current = content;

    const onCutsChangeRef = useRef(onCutsChange);
    onCutsChangeRef.current = onCutsChange;

    // Shared open toggles of the page: writers set them, everyone follows them
    const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
    const openCuts = useSelector((state) => {
      const page = selectPageById(state, pageId);
      return page ? page.openCuts : undefined;
    });

    const projectId = useSelector((state) => {
      const page = selectPageById(state, pageId);
      return page ? page.projectId : undefined;
    });

    const openCutsRef = useRef(openCuts);
    openCutsRef.current = openCuts;

    const canWriteRef = useRef(canWrite);
    canWriteRef.current = canWrite;

    const commentsRef = useRef(comments);
    commentsRef.current = comments;

    const activeCommentIdRef = useRef(activeCommentId);
    activeCommentIdRef.current = activeCommentId;

    const onCommentClickRef = useRef(onCommentClick);
    onCommentClickRef.current = onCommentClick;

    const onSelectionChangeRef = useRef(onSelectionChange);
    onSelectionChangeRef.current = onSelectionChange;

    const onSyncedRef = useRef(onSynced);
    onSyncedRef.current = onSynced;

    const onReferenceOpenRef = useRef(onReferenceOpen);
    onReferenceOpenRef.current = onReferenceOpen;

    const onUnsentDroppedRef = useRef(onUnsentDropped);
    onUnsentDroppedRef.current = onUnsentDropped;

    // Local edits not yet saved by `save` (the embedded page's close), and their count
    const hasLocalEditsRef = useRef(false);
    const editsCountRef = useRef(0);

    // Unmounted: nothing is polled or retried any more
    const isDisposedRef = useRef(false);

    useEffect(() => {
      isDisposedRef.current = false;

      return () => {
        isDisposedRef.current = true;
      };
    }, []);

    const shareOpenCuts = useCallback(
      (nextOpenCuts) => {
        if (canWriteRef.current && !isSameCuts(nextOpenCuts, openCutsRef.current || [])) {
          openCutsRef.current = nextOpenCuts;
          dispatch(entryActions.updatePageOpenCuts(pageId, nextOpenCuts));
        }
      },
      [pageId, dispatch],
    );

    const shareOpenCutsRef = useRef(shareOpenCuts);
    shareOpenCutsRef.current = shareOpenCuts;

    const isEditableRef = useRef(false);
    const providerRef = useRef(null);

    // Final snapshot prepared when the snapshot effect is cleaned up, sent once the provider has
    // had all updates acknowledged (a snapshot of unsent changes would make `content` differ from
    // the document of the server)
    const finalSnapshotRef = useRef(null);

    const { doc, fragment, awareness } = useMemo(() => {
      const nextDoc = new Y.Doc();

      return {
        doc: nextDoc,
        fragment: nextDoc.getXmlFragment(FRAGMENT_NAME),
        awareness: new Awareness(nextDoc),
      };
    }, []);

    const extension = useMemo(
      () =>
        createCollabExtension({
          fragment,
          awareness,
          isEditable: () => isEditableRef.current,
          cutState: {
            getOpenCuts: () => openCutsRef.current,
            onOpenCutsChange: (nextOpenCuts) => shareOpenCutsRef.current(nextOpenCuts),
            onCutsChange: (total) => onCutsChangeRef.current(total),
            isArrowTapHandled: isBare,
          },
          references: {
            basePath: Config.BASE_PATH,
            isTapHandled: isBare,
            onOpen: (path, isNewTab) => {
              if (onReferenceOpenRef.current) {
                onReferenceOpenRef.current(path);
              } else if (isNewTab) {
                window.open(path, '_blank', 'noopener');
              } else {
                dispatch(push(path));
              }
            },
          },
          comments: {
            getComments: () => commentsRef.current,
            getActiveId: () => activeCommentIdRef.current,
            onCommentClick: (id) => onCommentClickRef.current(id),
            onSelectionChange: (selection) => onSelectionChangeRef.current(selection),
          },
        }),
      [fragment, awareness, dispatch, isBare],
    );

    // Set once the editor exists: the menu entries are built before it
    const getViewRef = useRef(null);

    const { toolbarsPreset, commandMenuActions } = useMemo(
      () =>
        createToolbars({
          isBare,
          titles: {
            card: () => t('common.card'),
            board: () => t('common.board'),
          },
          onReference: (type) => {
            const view = getViewRef.current();

            if (view) {
              setReference({ type, rect: view.coordsAtPos(view.state.selection.from) });
            }
          },
        }),
      [t, isBare],
    );

    const editor = useMarkdownEditor({
      md: {
        breaks: true,
        linkify: true,
        linkifyTlds: null,
      },
      handlers: {
        uploadFile: fileUploadHandler,
      },
      initial: {
        markup: '',
        mode: 'wysiwyg',
        toolbarVisible: canWrite && !isBare,
      },
      wysiwygConfig: {
        extensions: (builder) => {
          extension(builder);
          safeLinksExtension(builder);
        },
        extensionOptions: {
          commandMenu: {
            actions: commandMenuActions,
          },
          history: historyOptions,
        },
        searchPanel: false,
      },
      experimental: {
        // Pages are WYSIWYG only: the markup is not co-edited
        beforeEditorModeChange: () => false,
      },
    });

    // eslint-disable-next-line no-underscore-dangle
    const getView = useCallback(() => editor._wysiwygView, [editor]);
    getViewRef.current = getView;

    const handleReferenceSelect = useCallback(
      (item) => {
        setReference(null);

        const view = getView();

        if (view) {
          insertReference(view, item);
        }
      },
      [getView],
    );

    const handleReferenceClose = useCallback(
      (isFocusReturned) => {
        setReference(null);

        const view = getView();

        if (view && isFocusReturned) {
          view.focus();
        }
      },
      [getView],
    );

    // `content` of the document as it is now, or null when there is nothing to send. `isForced`: also
    // when it looks like what the page has (the store holds what was sent, not what arrived).
    const buildSnapshot = useCallback(
      (isForced) => {
        const markdown = editor.getValue().trim() || null;
        const docSnapshot = encodeSnapshot(doc);

        if (markdown && markdown.length > MAX_CONTENT_LENGTH) {
          return null;
        }

        if (!isForced && markdown === (contentRef.current || null)) {
          return null;
        }

        return {
          content: markdown,
          fromCollab: true,
          docSnapshot,
        };
      },
      [doc, editor],
    );

    // Resolves to true once the server has all local changes and the markdown snapshot of them,
    // false when that is not the case by `deadline`
    const save = useCallback(
      async (deadline) => {
        if (!canWriteRef.current) {
          return true;
        }

        // Polls until everything is saved: one step after the other
        /* eslint-disable no-await-in-loop */
        for (;;) {
          if (isDisposedRef.current) {
            return false;
          }

          const provider = providerRef.current;
          const hasUnsentChanges = !!provider && provider.hasUnsentChanges();

          if (!hasLocalEditsRef.current && !hasUnsentChanges) {
            return true;
          }

          if (provider && provider.isSettled()) {
            const editsCount = editsCountRef.current;
            const snapshot = buildSnapshot(true);
            let isSaved = !snapshot; // too long for `content`: the document itself is saved

            if (snapshot) {
              try {
                const { item } = await Promise.race([
                  api.updatePage(
                    pageId,
                    snapshot,
                    getAuthHeaders(selectors.selectAccessToken(store.getState())),
                  ),
                  sleep(Math.max(0, deadline - Date.now())).then(() => Promise.reject()),
                ]);

                // A snapshot older than the server's document is dropped (the answer is the page
                // as it was): try again once the newer changes have arrived
                if (item.content === snapshot.content) {
                  dispatch(actions.updatePage.success(item));
                  isSaved = true;
                }
              } catch {
                /* empty: tried again below */
              }
            }

            if (isSaved && editsCount === editsCountRef.current) {
              hasLocalEditsRef.current = false;
              return true;
            }
          }

          if (Date.now() >= deadline) {
            return false;
          }

          await sleep(SAVE_POLL_DELAY);
        }
        /* eslint-enable no-await-in-loop */
      },
      [pageId, store, dispatch, buildSnapshot],
    );

    useImperativeHandle(
      ref,
      () => ({
        save,
        // Leaves the session (what is pending is sent first)
        leave: () => (providerRef.current ? providerRef.current.destroy() : Promise.resolve()),
        rejoin: () => providerRef.current && providerRef.current.rejoin(),
        hasUnsentChanges: () => !!providerRef.current && providerRef.current.hasUnsentChanges(),
        // Edits of the user (not the first build of the document) the server does not have
        hasUnsentEdits: () =>
          hasLocalEditsRef.current &&
          !!providerRef.current &&
          providerRef.current.hasUnsentChanges(),
        getView,
        runAction: (name) => runToolbarAction(editor.wysiwygEditor, name),
        getToolbarState: () => getToolbarState(editor.wysiwygEditor),
        openReference: (type) => {
          const view = getView();

          if (view) {
            setReference({ type, rect: view.coordsAtPos(view.state.selection.from) });
          }
        },
        setAllCutsOpen: (isOpen) => {
          const view = getView();

          if (view) {
            shareOpenCuts(setAllEditorCutsOpen(view.dom, isOpen));
          }
        },
        getSelectionAnchor: () => {
          const view = getView();

          return view ? getSelectionAnchor(view) : null;
        },
        applySuggestion: (comment) => {
          const view = getView();

          return view ? applySuggestion(view, comment) : 'missing';
        },
        scrollToComment: (comment) => {
          const view = getView();

          return view ? scrollToComment(view, comment) : false;
        },
      }),
      [getView, shareOpenCuts, save, editor],
    );

    // Redraw the highlights of the comments
    useEffect(() => {
      const view = getView();

      if (view && isSynced) {
        refreshComments(view);
      }
    }, [comments, activeCommentId, isSynced, getView]);

    // Follow changes of the shared state (from others, or our own once applied)
    useEffect(() => {
      const view = getView();

      if (view && openCuts) {
        applyEditorOpenCuts(view.dom, openCuts);
      }
    }, [openCuts, getView]);

    useEffect(() => {
      // A kept but hidden tab: not shown to others as being on it
      if (isAway) {
        awareness.setLocalState(null);
        return;
      }

      if (awareness.getLocalState() === null) {
        awareness.setLocalState({});
      }

      awareness.setLocalStateField('user', {
        id: currentUser.id,
        name: currentUser.name,
        color: getUserColor(currentUser.id),
      });
    }, [awareness, isAway, currentUser.id, currentUser.name]);

    // Markdown snapshot of the document (`content`, used by search, webhooks, API readers), sent
    // by writers once idle after any change of the document: their own, or one received from
    // others (the merged document is what `content` must follow). The snapshot carries the state
    // of the document it was serialized from, the server drops it if it has a newer one.
    useEffect(() => {
      if (!canWrite) {
        return undefined;
      }

      let isReady = false; // after the first sync: opening a page changes nothing
      let hasChanges = false;
      let timeout = null;

      let scheduleSnapshot = null;
      let isDisposed = false;

      const sendSnapshot = () => {
        timeout = null;

        if (!hasChanges || !isReady) {
          return;
        }

        if (isBare && hasLocalEditsRef.current) {
          // The embedded page waits for the answer, to know on close what is left to save
          hasChanges = false;
          save(Date.now() + SNAPSHOT_DELAY).then((isSaved) => {
            if (!isSaved) {
              scheduleSnapshot();
            }
          });
          return;
        }

        const provider = providerRef.current;

        if (!provider || !provider.isSettled()) {
          // The server does not have all changes yet: try again later
          timeout = setTimeout(sendSnapshot, SNAPSHOT_DELAY);
          return;
        }

        hasChanges = false;

        const snapshot = buildSnapshot();

        if (snapshot) {
          dispatch(entryActions.updatePage(pageId, snapshot));
        }
      };

      scheduleSnapshot = () => {
        if (isDisposed) {
          return;
        }

        hasChanges = true;

        clearTimeout(timeout);
        timeout = setTimeout(sendSnapshot, SNAPSHOT_DELAY);
      };

      const handleUpdate = () => {
        if (isReady) {
          scheduleSnapshot();
        }
      };

      const handleInit = () => {
        hasChanges = false;
      };

      const handleSynced = () => {
        if (isReady) {
          // Rejoined: whatever was sent while disconnected may not have reached the server
          scheduleSnapshot();
        }

        isReady = true;
      };

      doc.on('update', handleUpdate);
      doc.on('pageInit', handleInit);
      doc.on('pageSynced', handleSynced);

      return () => {
        isDisposed = true;

        doc.off('update', handleUpdate);
        doc.off('pageInit', handleInit);
        doc.off('pageSynced', handleSynced);

        clearTimeout(timeout);

        finalSnapshotRef.current = hasChanges && isReady ? buildSnapshot() : null;
      };
    }, [pageId, canWrite, doc, dispatch, buildSnapshot, save, isBare]);

    useEffect(() => {
      const handleUpdate = (_, origin) => {
        // Not before the editor can be typed in: what it writes on its own is nothing to save
        if (isEditableRef.current && !(origin instanceof PageCollabProvider)) {
          hasLocalEditsRef.current = true;
          editsCountRef.current += 1;
        }
      };

      // Building the document from the page's markdown changes nothing
      const handleInit = () => {
        hasLocalEditsRef.current = false;
      };

      doc.on('update', handleUpdate);
      doc.on('pageInit', handleInit);

      return () => {
        doc.off('update', handleUpdate);
        doc.off('pageInit', handleInit);
      };
    }, [doc]);

    useEffect(() => {
      const handleUpdate = () => {
        setIsEmpty(fragment.length === 0);
      };

      doc.on('update', handleUpdate);

      return () => {
        doc.off('update', handleUpdate);
      };
    }, [doc, fragment]);

    useEffect(() => {
      const provider = new PageCollabProvider({
        pageId,
        doc,
        awareness,
        getHeaders: () => getAuthHeaders(selectors.selectAccessToken(store.getState())),
        onSynced: ({ needsInit }) => {
          const view = getView();

          if (needsInit && fragment.length === 0) {
            // First writer on a page without a document: build it from the markdown content
            editor.replace(contentRef.current || '');
            doc.emit('pageInit', []);

            const undoState = view && yUndoPluginKey.getState(view.state);

            if (undoState) {
              undoState.undoManager.clear();
            }
          }

          doc.emit('pageSynced', []);

          isEditableRef.current = canWrite;

          if (view) {
            refreshEditable(view);
          }

          setIsEmpty(fragment.length === 0);
          setIsSynced(true);
          onSyncedRef.current({ canWrite });
        },
        onWriteDenied,
        onReset,
      });

      providerRef.current = provider;
      provider.start();

      return () => {
        const finalSnapshot = finalSnapshotRef.current;
        finalSnapshotRef.current = null;

        providerRef.current = null;

        // Ended with changes the server does not have, and not because it replaced the document:
        // the next session may not be allowed to send them (write access removed)
        const hasUnsentChanges =
          hasLocalEditsRef.current && !provider.isDiscarded && provider.hasUnsentChanges();

        provider.destroy().then((isAcknowledged) => {
          if (hasUnsentChanges && (!isAcknowledged || !provider.canWrite)) {
            if (onUnsentDroppedRef.current) {
              onUnsentDroppedRef.current();
            }
          } else if (isAcknowledged && finalSnapshot) {
            dispatch(entryActions.updatePage(pageId, finalSnapshot));
          }
        });
      };
    }, [
      pageId,
      canWrite,
      doc,
      fragment,
      awareness,
      editor,
      store,
      getView,
      dispatch,
      onReset,
      onWriteDenied,
    ]);

    useEffect(
      () => () => {
        awareness.destroy();
        doc.destroy();
      },
      [doc, awareness],
    );

    // Viewers of a page whose document no writer has built yet see the markdown content
    const isFallbackShown = isSynced && !canWrite && isEmpty && !!content;

    return (
      <div className={styles.session}>
        <Presence awareness={awareness} />
        {!isSynced &&
          (placeholder || (
            <div className={styles.loaderWrapper}>
              <Loader active inverted size="small" />
            </div>
          ))}
        {isFallbackShown && (
          <div className={styles.fallback}>
            <Markdown>{content}</Markdown>
          </div>
        )}
        <div
          className={classNames(
            styles.wrapper,
            !canWrite && styles.wrapperReadOnly,
            (!isSynced || isFallbackShown) && styles.wrapperHidden,
          )}
          data-testid="page-editor"
        >
          <MarkdownEditorView
            stickyToolbar
            settingsVisible={false}
            editor={editor}
            toolbarsPreset={toolbarsPreset}
            className={styles.editor}
          />
        </div>
        {reference && (
          <ReferencePicker
            type={reference.type}
            projectId={projectId}
            rect={reference.rect}
            isDocked={isBare}
            onSelect={handleReferenceSelect}
            onClose={handleReferenceClose}
          />
        )}
      </div>
    );
  },
);

Session.propTypes = {
  pageId: PropTypes.string.isRequired,
  content: PropTypes.string,
  canWrite: PropTypes.bool.isRequired,
  comments: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })),
  activeCommentId: PropTypes.string,
  onCutsChange: PropTypes.func.isRequired,
  onCommentClick: PropTypes.func,
  onSelectionChange: PropTypes.func,
  onReset: PropTypes.func.isRequired,
  onWriteDenied: PropTypes.func.isRequired,
  isBare: PropTypes.bool,
  onSynced: PropTypes.func,
  onReferenceOpen: PropTypes.func,
  onUnsentDropped: PropTypes.func,
  isAway: PropTypes.bool,
  placeholder: PropTypes.node,
};

Session.defaultProps = {
  content: null,
  comments: [],
  activeCommentId: null,
  onCommentClick: () => {},
  onSelectionChange: () => {},
  isBare: false,
  onSynced: () => {},
  onReferenceOpen: undefined,
  onUnsentDropped: undefined,
  isAway: false,
  placeholder: null,
};

export default Session;
