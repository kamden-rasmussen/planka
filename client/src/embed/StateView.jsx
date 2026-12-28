/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Loader } from 'semantic-ui-react';

import Config from '../constants/Config';
import { saveReturnPath } from './paths';
import { LoadStatuses } from './state';

import styles from './Embed.module.scss';

const handleSignInClick = () => {
  saveReturnPath(window.sessionStorage, window.location.pathname);
};

// What is shown instead of (or over) the page: loading and the problems, in plain words
const StateView = React.memo(({ status, canSignIn, onRetry }) => {
  const [t] = useTranslation();

  return (
    <div className={styles.state} role="alert" data-testid="embed-state" data-status={status}>
      {status === LoadStatuses.LOADING ? (
        <>
          <div className={styles.loader}>
            <Loader active inline size="medium" />
          </div>
          <p>{t('common.embedStateText_loading')}</p>
        </>
      ) : (
        <>
          <h1>{t(`common.embedState_${status}`)}</h1>
          <p>
            {status === LoadStatuses.UNAUTHORIZED && !canSignIn
              ? t('common.embedStateText_appUnauthorized')
              : t(`common.embedStateText_${status}`)}
          </p>
          {status === LoadStatuses.UNAUTHORIZED && canSignIn && (
            <a
              className={styles.action}
              href={`${Config.BASE_PATH}/login`}
              onClick={handleSignInClick}
            >
              {t('action.embedSignIn')}
            </a>
          )}
          {(status === LoadStatuses.OFFLINE || status === LoadStatuses.FAILED) && (
            <button type="button" className={styles.action} onClick={onRetry}>
              {t('action.embedRetry')}
            </button>
          )}
        </>
      )}
    </div>
  );
});

StateView.propTypes = {
  status: PropTypes.oneOf(Object.values(LoadStatuses)).isRequired,
  canSignIn: PropTypes.bool.isRequired,
  onRetry: PropTypes.func.isRequired,
};

export default StateView;
