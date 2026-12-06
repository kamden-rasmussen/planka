/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { call, put } from 'redux-saga/effects';

import request from '../request';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';

export function* createPageMembership(pageId, data) {
  const localId = yield call(createLocalId);

  yield put(
    actions.createPageMembership({
      ...data,
      pageId,
      id: localId,
    }),
  );

  let pageMembership;
  try {
    ({ item: pageMembership } = yield call(request, api.createPageMembership, pageId, data));
  } catch (error) {
    yield put(actions.createPageMembership.failure(localId, error));
    return;
  }

  yield put(actions.createPageMembership.success(localId, pageMembership));
}

export function* handlePageMembershipCreate(pageMembership, users) {
  yield put(actions.handlePageMembershipCreate(pageMembership, users));
}

export function* updatePageMembership(id, data) {
  yield put(actions.updatePageMembership(id, data));

  let pageMembership;
  try {
    ({ item: pageMembership } = yield call(request, api.updatePageMembership, id, data));
  } catch (error) {
    yield put(actions.updatePageMembership.failure(id, error));
    return;
  }

  yield put(actions.updatePageMembership.success(pageMembership));
}

export function* handlePageMembershipUpdate(pageMembership) {
  yield put(actions.handlePageMembershipUpdate(pageMembership));
}

export function* deletePageMembership(id) {
  yield put(actions.deletePageMembership(id));

  let pageMembership;
  try {
    ({ item: pageMembership } = yield call(request, api.deletePageMembership, id));
  } catch (error) {
    yield put(actions.deletePageMembership.failure(id, error));
    return;
  }

  yield put(actions.deletePageMembership.success(pageMembership));
}

export function* handlePageMembershipDelete(pageMembership) {
  yield put(actions.handlePageMembershipDelete(pageMembership));
}

export default {
  createPageMembership,
  handlePageMembershipCreate,
  updatePageMembership,
  handlePageMembershipUpdate,
  deletePageMembership,
  handlePageMembershipDelete,
};
