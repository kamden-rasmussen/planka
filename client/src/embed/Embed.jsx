/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../selectors';
import { createCloseController } from './close-controller';
import { getCredential } from './credential';
import { isCompactHeight } from './layout';
import { LoadStatuses, getErrorMessageCode, getLoadErrorStatus } from './state';
import load from './load';
import embedSaga from './saga';
import useViewport from './use-viewport';
import EmbedPage from './EmbedPage';
import StateView from './StateView';

import styles from './Embed.module.scss';

const RETRY_DELAY = 5000;

/*
 * The page editor inside the app's WebView (or a browser): loading, the terminal states and the
 * close message. The page itself is EmbedPage.
 */
const Embed = React.memo(({ pageId, bridge, runSaga }) => {
  const [loadStatus, setLoadStatus] = useState(
    pageId ? LoadStatuses.LOADING : LoadStatuses.NOT_FOUND,
  );
  const [hasLoaded, setHasLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [isOnline, setIsOnline] = useState(() => window.navigator.onLine);
  const [closePhase, setClosePhase] = useState('open');

  const store = useStore();
  const viewport = useViewport();
  const [t] = useTranslation();

  const handlesRef = useRef(null);
  const isSagaStartedRef = useRef(false);

  // Without the app's credential and without a session there is nothing to load with
  const isSignedOut = !getCredential() && !selectors.selectAccessToken(store.getState());

  const handleStatus = useCallback((status) => {
    setLoadStatus(status);
  }, []);

  useEffect(() => {
    if (!pageId) {
      return undefined;
    }

    if (isSignedOut) {
      setLoadStatus(LoadStatuses.UNAUTHORIZED);
      return undefined;
    }

    if (!isSagaStartedRef.current) {
      isSagaStartedRef.current = true;
      runSaga(embedSaga, {
        onUnauthorized: () => handleStatus(LoadStatuses.UNAUTHORIZED),
      });
    }

    let isStale = false;
    setLoadStatus(LoadStatuses.LOADING);

    load(store, pageId).then(
      () => {
        if (!isStale) {
          setHasLoaded(true);
          setLoadStatus(LoadStatuses.LOADED);
        }
      },
      (error) => {
        if (!isStale) {
          setLoadStatus(getLoadErrorStatus(error));
        }
      },
    );

    return () => {
      isStale = true;
    };
  }, [pageId, attempt, isSignedOut, store, runSaga, handleStatus]);

  const handleRetry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (loadStatus !== LoadStatuses.OFFLINE) {
      return undefined;
    }

    const timeout = setTimeout(handleRetry, RETRY_DELAY);
    window.addEventListener('online', handleRetry);

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('online', handleRetry);
    };
  }, [loadStatus, handleRetry]);

  useEffect(() => {
    const update = () => {
      setIsOnline(window.navigator.onLine);
    };

    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const closeController = useMemo(
    () =>
      createCloseController({
        save: (deadline) => (handlesRef.current ? handlesRef.current.save(deadline) : true),
        leave: () => (handlesRef.current ? handlesRef.current.leave() : Promise.resolve()),
        post: bridge.post,
        blur: () => document.activeElement && document.activeElement.blur(),
        onStateChange: setClosePhase,
      }),
    [bridge],
  );

  useEffect(() => bridge.listen(closeController.receive), [bridge, closeController]);

  const errorCode = getErrorMessageCode(loadStatus);

  useEffect(() => {
    if (errorCode) {
      bridge.post({ type: 'error', code: errorCode });
    }
  }, [errorCode, bridge]);

  const isPageMounted =
    hasLoaded &&
    closePhase !== 'closed' &&
    ![LoadStatuses.NOT_FOUND, LoadStatuses.DELETED].includes(loadStatus);

  return (
    <div
      className={classNames(styles.root, isCompactHeight(viewport.height) && styles.compact)}
      style={{ top: viewport.top, height: viewport.height }}
      data-testid="embed-root"
    >
      {isPageMounted && (
        <EmbedPage
          initialPageId={pageId}
          bridge={bridge}
          handlesRef={handlesRef}
          isOnline={isOnline}
          viewportHeight={viewport.height}
          onStatus={handleStatus}
        />
      )}
      {closePhase === 'closed' && <div className={styles.state} data-testid="embed-closed" />}
      {closePhase !== 'closed' && loadStatus !== LoadStatuses.LOADED && (
        <StateView
          status={loadStatus}
          canSignIn={!getCredential() && !bridge.isInApp()}
          onRetry={handleRetry}
        />
      )}
      {closePhase === 'closing' && (
        <div className={styles.closing} role="status">
          {t('common.embedStatus_saving')}
        </div>
      )}
    </div>
  );
});

Embed.propTypes = {
  pageId: PropTypes.string,
  bridge: PropTypes.shape({
    post: PropTypes.func.isRequired,
    listen: PropTypes.func.isRequired,
    isInApp: PropTypes.func.isRequired,
  }).isRequired,
  runSaga: PropTypes.func.isRequired,
};

Embed.defaultProps = {
  pageId: null,
};

export default Embed;
