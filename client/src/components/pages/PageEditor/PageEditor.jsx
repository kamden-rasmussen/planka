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

const PageEditor = React.forwardRef(({ pageId, content, canWrite, onCutsChange }, ref) => {
  const [sessionIndex, setSessionIndex] = useState(0);
  const [isWriteDenied, setIsWriteDenied] = useState(false);
  const [isUnavailable, setIsUnavailable] = useState(false);

  const sessionRef = React.useRef(null);

  const isWritable = canWrite && !isWriteDenied;

  const handleReset = useCallback((nextIsUnavailable) => {
    if (nextIsUnavailable) {
      setIsUnavailable(true);
    } else {
      setSessionIndex((prevSessionIndex) => prevSessionIndex + 1);
    }
  }, []);

  const handleWriteDenied = useCallback(() => {
    setIsWriteDenied(true);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      setAllCutsOpen: (isOpen) => sessionRef.current && sessionRef.current.setAllCutsOpen(isOpen),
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
        onCutsChange={onCutsChange}
        onReset={handleReset}
        onWriteDenied={handleWriteDenied}
      />
    </ThemeProvider>
  );
});

PageEditor.propTypes = {
  pageId: PropTypes.string.isRequired,
  content: PropTypes.string,
  canWrite: PropTypes.bool.isRequired,
  onCutsChange: PropTypes.func.isRequired,
};

PageEditor.defaultProps = {
  content: null,
};

export default React.memo(PageEditor);
