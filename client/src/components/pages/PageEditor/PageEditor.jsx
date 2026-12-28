/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useImperativeHandle, useState } from 'react';
import PropTypes from 'prop-types';
import { ThemeProvider } from '@gravity-ui/uikit';

import Session from './Session';

import styles from './PageEditor.module.scss';

/*
 * Live (co-edited) page content: Gravity WYSIWYG editor bound to the page's Yjs document.
 * Read-only for users without write access. A session (document + provider + editor) is started
 * over when the document is reset on the server, or when write access changes.
 */

const PageEditor = React.forwardRef(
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
      isBare,
      onSynced,
      onReferenceOpen,
      onWriteLost,
      onUnavailable,
      isAway,
      placeholder,
    },
    ref,
  ) => {
    const [sessionIndex, setSessionIndex] = useState(0);
    const [isWriteDenied, setIsWriteDenied] = useState(false);
    const [isUnavailable, setIsUnavailable] = useState(false);

    const sessionRef = React.useRef(null);

    const isWritable = canWrite && !isWriteDenied;

    const onWriteLostRef = React.useRef(onWriteLost);
    onWriteLostRef.current = onWriteLost;

    const onUnavailableRef = React.useRef(onUnavailable);
    onUnavailableRef.current = onUnavailable;

    const handleReset = useCallback((nextIsUnavailable) => {
      if (nextIsUnavailable) {
        setIsUnavailable(true);

        if (onUnavailableRef.current) {
          onUnavailableRef.current();
        }
      } else {
        setSessionIndex((prevSessionIndex) => prevSessionIndex + 1);
      }
    }, []);

    const handleWriteDenied = useCallback(() => {
      setIsWriteDenied(true);

      if (onWriteLostRef.current) {
        onWriteLostRef.current();
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        // The co-editing session, for the embedded page (saving, its own toolbar)
        getSession: () => sessionRef.current,
        setAllCutsOpen: (isOpen) => sessionRef.current && sessionRef.current.setAllCutsOpen(isOpen),
        getSelectionAnchor: () =>
          sessionRef.current ? sessionRef.current.getSelectionAnchor() : null,
        applySuggestion: (comment) =>
          sessionRef.current ? sessionRef.current.applySuggestion(comment) : 'missing',
        scrollToComment: (comment) =>
          sessionRef.current ? sessionRef.current.scrollToComment(comment) : false,
      }),
      [],
    );

    useEffect(() => {
      setIsWriteDenied(false);
      setIsUnavailable(false);
    }, [pageId, canWrite]);

    if (isUnavailable) {
      return null;
    }

    // The editor chrome (its popups too) follows the system light/dark setting, like the page
    return (
      <ThemeProvider theme="system" rootClassName={styles.themeRoot}>
        <Session
          key={`${pageId}:${sessionIndex}:${isWritable}`}
          ref={sessionRef}
          pageId={pageId}
          content={content}
          canWrite={isWritable}
          comments={comments}
          activeCommentId={activeCommentId}
          onCutsChange={onCutsChange}
          onCommentClick={onCommentClick}
          onSelectionChange={onSelectionChange}
          onReset={handleReset}
          onWriteDenied={handleWriteDenied}
          isBare={isBare}
          onSynced={onSynced}
          onReferenceOpen={onReferenceOpen}
          onUnsentDropped={onWriteLost}
          isAway={isAway}
          placeholder={placeholder}
        />
      </ThemeProvider>
    );
  },
);

PageEditor.propTypes = {
  pageId: PropTypes.string.isRequired,
  content: PropTypes.string,
  canWrite: PropTypes.bool.isRequired,
  comments: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })),
  activeCommentId: PropTypes.string,
  onCutsChange: PropTypes.func.isRequired,
  onCommentClick: PropTypes.func,
  onSelectionChange: PropTypes.func,
  isBare: PropTypes.bool, // no toolbars of its own (the embedded page has its own)
  onSynced: PropTypes.func,
  onReferenceOpen: PropTypes.func,
  onWriteLost: PropTypes.func,
  onUnavailable: PropTypes.func,
  isAway: PropTypes.bool, // kept while something else is shown
  placeholder: PropTypes.node, // shown until the document has arrived
};

PageEditor.defaultProps = {
  content: null,
  comments: [],
  activeCommentId: null,
  onCommentClick: undefined,
  onSelectionChange: undefined,
  isBare: false,
  onSynced: undefined,
  onReferenceOpen: undefined,
  onWriteLost: undefined,
  onUnavailable: undefined,
  isAway: false,
  placeholder: undefined,
};

export default React.memo(PageEditor);
