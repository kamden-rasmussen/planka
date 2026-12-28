/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { call, cancel, fork, take } from 'redux-saga/effects';

import watchers from './watchers';
import services from './services';
import runWatchers from '../run-watchers';
import ActionTypes from '../../constants/ActionTypes';
import Config from '../../constants/Config';
import { takeReturnPath } from '../../embed/paths';

export default function* loginSaga() {
  const watcherTasks = yield runWatchers(watchers);

  yield fork(services.initializeLogin);

  yield take([
    ActionTypes.AUTHENTICATE__SUCCESS,
    ActionTypes.WITH_OIDC_AUTHENTICATE__SUCCESS,
    ActionTypes.TERMS_ACCEPT__SUCCESS,
  ]);

  yield cancel(watcherTasks);

  // Signed in from the embedded page editor: back to it
  const returnPath = takeReturnPath(window.sessionStorage, Config.BASE_PATH);

  if (returnPath) {
    window.location.replace(returnPath);
    yield take(() => false);
  }

  yield call(services.goToRoot);
}
