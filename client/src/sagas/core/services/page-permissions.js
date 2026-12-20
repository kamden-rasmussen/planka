/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import pick from 'lodash/pick';
import { call, put, select } from 'redux-saga/effects';

import request from '../request';
import actions from '../../../actions';
import api from '../../../api';
import selectors from '../../../selectors';
import { createLocalId } from '../../../utils/local-id';
import { normalizeGrantRights } from '../../../utils/page-permissions';

export function* createPagePermission(pageId, data) {
  const localId = yield call(createLocalId);

  yield put(
    actions.createPagePermission({
      canRead: false,
      canComment: false,
      canWrite: false,
      canDelete: false,
      isAdmin: false,
      ...normalizeGrantRights(data),
      pageId,
      id: localId,
    }),
  );

  let pagePermission;
  try {
    ({ item: pagePermission } = yield call(request, api.createPagePermission, pageId, data));
  } catch (error) {
    yield put(actions.createPagePermission.failure(localId, error));
    return;
  }

  yield put(actions.createPagePermission.success(localId, pagePermission));
}

export function* handlePagePermissionCreate(pagePermission, users) {
  yield put(actions.handlePagePermissionCreate(pagePermission, users));
}

export function* handlePageShareableUsersFetch(users) {
  yield put(actions.handlePageShareableUsersFetch(users));
}

export function* updatePagePermission(id, data) {
  const prevPagePermission = yield select(selectors.selectPagePermissionById, id);
  const nextData = normalizeGrantRights(data);

  const prevData = prevPagePermission ? pick(prevPagePermission, Object.keys(nextData)) : undefined;

  yield put(actions.updatePagePermission(id, nextData));

  let pagePermission;
  try {
    ({ item: pagePermission } = yield call(request, api.updatePagePermission, id, nextData));
  } catch (error) {
    yield put(actions.updatePagePermission.failure(id, error, prevData));
    return;
  }

  yield put(actions.updatePagePermission.success(pagePermission));
}

export function* handlePagePermissionUpdate(pagePermission) {
  yield put(actions.handlePagePermissionUpdate(pagePermission));
}

export function* deletePagePermission(id) {
  yield put(actions.deletePagePermission(id));

  let pagePermission;
  try {
    ({ item: pagePermission } = yield call(request, api.deletePagePermission, id));
  } catch (error) {
    yield put(actions.deletePagePermission.failure(id, error));
    return;
  }

  yield put(actions.deletePagePermission.success(pagePermission));
}

export function* handlePagePermissionDelete(pagePermission) {
  yield put(actions.handlePagePermissionDelete(pagePermission));
}

export default {
  createPagePermission,
  handlePagePermissionCreate,
  handlePageShareableUsersFetch,
  updatePagePermission,
  handlePagePermissionUpdate,
  deletePagePermission,
  handlePagePermissionDelete,
};
