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
import { normalizeGrantRights } from '../../../utils/object-permissions';

export function* createSheetPermission(sheetId, data) {
  const localId = yield call(createLocalId);

  yield put(
    actions.createSheetPermission({
      canRead: false,
      canWrite: false,
      canDelete: false,
      isAdmin: false,
      ...normalizeGrantRights(data),
      sheetId,
      id: localId,
    }),
  );

  let sheetPermission;
  try {
    ({ item: sheetPermission } = yield call(request, api.createSheetPermission, sheetId, data));
  } catch (error) {
    yield put(actions.createSheetPermission.failure(localId, error));
    return;
  }

  yield put(actions.createSheetPermission.success(localId, sheetPermission));
}

export function* handleSheetPermissionCreate(sheetPermission, users) {
  yield put(actions.handleSheetPermissionCreate(sheetPermission, users));
}

export function* handleSheetShareableUsersFetch(users) {
  yield put(actions.handleSheetShareableUsersFetch(users));
}

export function* updateSheetPermission(id, data) {
  const prevSheetPermission = yield select(selectors.selectSheetPermissionById, id);
  const nextData = normalizeGrantRights(data);

  const prevData = prevSheetPermission
    ? pick(prevSheetPermission, Object.keys(nextData))
    : undefined;

  yield put(actions.updateSheetPermission(id, nextData));

  let sheetPermission;
  try {
    ({ item: sheetPermission } = yield call(request, api.updateSheetPermission, id, nextData));
  } catch (error) {
    yield put(actions.updateSheetPermission.failure(id, error, prevData));
    return;
  }

  yield put(actions.updateSheetPermission.success(sheetPermission));
}

export function* handleSheetPermissionUpdate(sheetPermission) {
  yield put(actions.handleSheetPermissionUpdate(sheetPermission));
}

export function* deleteSheetPermission(id) {
  yield put(actions.deleteSheetPermission(id));

  let sheetPermission;
  try {
    ({ item: sheetPermission } = yield call(request, api.deleteSheetPermission, id));
  } catch (error) {
    yield put(actions.deleteSheetPermission.failure(id, error));
    return;
  }

  yield put(actions.deleteSheetPermission.success(sheetPermission));
}

export function* handleSheetPermissionDelete(sheetPermission) {
  yield put(actions.handleSheetPermissionDelete(sheetPermission));
}

export default {
  createSheetPermission,
  handleSheetPermissionCreate,
  handleSheetShareableUsersFetch,
  updateSheetPermission,
  handleSheetPermissionUpdate,
  deleteSheetPermission,
  handleSheetPermissionDelete,
};
