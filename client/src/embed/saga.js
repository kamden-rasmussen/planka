/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * The part of the app's saga the embedded page needs: the socket and the live events of the pages,
 * their permissions and the people and boards around them. No login, no routing, and a lost
 * sign-in is only reported (no cookie is cleared, nothing is redirected).
 */

import { apply, takeEvery } from 'redux-saga/effects';

import { socket } from '../api';
import EntryActionTypes from '../constants/EntryActionTypes';
import runWatchers from '../sagas/run-watchers';
import boardMemberships from '../sagas/core/watchers/board-memberships';
import boards from '../sagas/core/watchers/boards';
import pagePermissions from '../sagas/core/watchers/page-permissions';
import pages from '../sagas/core/watchers/pages';
import projectManagers from '../sagas/core/watchers/project-managers';
import projects from '../sagas/core/watchers/projects';
import socketWatchers from '../sagas/core/watchers/socket';
import users from '../sagas/core/watchers/users';

export default function* embedSaga({ onUnauthorized }) {
  yield takeEvery(EntryActionTypes.LOGOUT, onUnauthorized);

  yield runWatchers([
    socketWatchers,
    pages,
    pagePermissions,
    boards,
    boardMemberships,
    projects,
    projectManagers,
    users,
  ]);

  yield apply(socket, socket.connect);
}
