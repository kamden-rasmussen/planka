/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../selectors';
import PageChromeContext from '../components/pages/PageChromeContext';
import PageEditor from '../components/pages/PageEditor';

import styles from './Embed.module.scss';

const noop = () => {};
const NO_COMMENTS = [];

// Where the presence avatars of a hidden editor go
const hiddenNode = document.createElement('div');

// The editor of one tab. A hidden one is a tab the user has been on: it is kept, so that it shows
// its content at once, also without a connection, and whatever it has left to send is sent.
const EmbedEditor = React.memo(
  ({
    pageId,
    isShown,
    canWrite,
    comments,
    activeCommentId,
    presenceNode,
    popupNode,
    isDisconnected,
    onRef,
    onSaveStateChange,
    onSynced,
    onCutsChange,
    onCommentClick,
    onReferenceOpen,
    onWriteLost,
    onUnavailable,
    onLost,
  }) => {
    const [t] = useTranslation();
    const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
    const content = useSelector((state) => {
      const page = selectPageById(state, pageId);
      return page ? page.content : null;
    });

    const context = useMemo(
      () => ({
        presenceNode: isShown ? presenceNode : hiddenNode,
        popupNode,
        onSaveStateChange: isShown ? onSaveStateChange : noop,
      }),
      [isShown, presenceNode, popupNode, onSaveStateChange],
    );

    const editorRef = useRef(null);

    const handleRef = useCallback(
      (element) => {
        if (element) {
          editorRef.current = element;
        }

        onRef(pageId, element);
      },
      [pageId, onRef],
    );

    const onLostRef = useRef(onLost);
    onLostRef.current = onLost;

    const checkUnsent = useCallback(() => {
      const session = editorRef.current && editorRef.current.getSession();

      if (session && session.hasUnsentEdits()) {
        onLostRef.current();
      }
    }, []);

    // Removed with changes the server does not have (page gone, access or sign-in lost). A layout
    // effect: it runs while the editor and its session still exist
    useLayoutEffect(() => checkUnsent, [checkUnsent]);
    const handleSynced = useCallback((data) => onSynced(pageId, data), [pageId, onSynced]);

    const handleCutsChange = useCallback(
      (total) => onCutsChange(pageId, total),
      [pageId, onCutsChange],
    );

    const handleUnavailable = useCallback(() => {
      checkUnsent(); // the editor is about to go
      onUnavailable(pageId);
    }, [pageId, onUnavailable, checkUnsent]);

    return (
      <div hidden={!isShown}>
        <PageChromeContext.Provider value={context}>
          <PageEditor
            isBare
            isAway={!isShown}
            placeholder={
              <p className={styles.placeholder} data-testid="embed-tab-placeholder">
                {t(isDisconnected ? 'common.embedTabOffline' : 'common.embedStateText_loading')}
              </p>
            }
            ref={handleRef}
            pageId={pageId}
            content={content}
            canWrite={canWrite}
            comments={isShown ? comments : NO_COMMENTS}
            activeCommentId={isShown ? activeCommentId : null}
            onSynced={handleSynced}
            onCutsChange={handleCutsChange}
            onCommentClick={onCommentClick}
            onSelectionChange={noop}
            onReferenceOpen={onReferenceOpen}
            onWriteLost={onWriteLost}
            onUnavailable={handleUnavailable}
          />
        </PageChromeContext.Provider>
      </div>
    );
  },
);

EmbedEditor.propTypes = {
  pageId: PropTypes.string.isRequired,
  isShown: PropTypes.bool.isRequired,
  canWrite: PropTypes.bool.isRequired,
  comments: PropTypes.arrayOf(PropTypes.object).isRequired, // eslint-disable-line react/forbid-prop-types
  activeCommentId: PropTypes.string,
  presenceNode: PropTypes.instanceOf(Element),
  popupNode: PropTypes.instanceOf(Element),
  isDisconnected: PropTypes.bool.isRequired,
  onRef: PropTypes.func.isRequired,
  onSaveStateChange: PropTypes.func.isRequired,
  onSynced: PropTypes.func.isRequired,
  onCutsChange: PropTypes.func.isRequired,
  onCommentClick: PropTypes.func.isRequired,
  onReferenceOpen: PropTypes.func.isRequired,
  onWriteLost: PropTypes.func.isRequired,
  onUnavailable: PropTypes.func.isRequired,
  onLost: PropTypes.func.isRequired,
};

EmbedEditor.defaultProps = {
  activeCommentId: null,
  presenceNode: null,
  popupNode: null,
};

export default EmbedEditor;
