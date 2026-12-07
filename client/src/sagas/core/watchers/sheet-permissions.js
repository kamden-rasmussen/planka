/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* sheetPermissionsWatchers() {
  yield all([
    takeEvery(EntryActionTypes.SHEET_PERMISSION_CREATE, ({ payload: { sheetId, data } }) =>
      services.createSheetPermission(sheetId, data),
    ),
    takeEvery(
      EntryActionTypes.SHEET_PERMISSION_CREATE_HANDLE,
      ({ payload: { sheetPermission, users } }) =>
        services.handleSheetPermissionCreate(sheetPermission, users),
    ),
    takeEvery(EntryActionTypes.SHEET_SHAREABLE_USERS_FETCH_HANDLE, ({ payload: { users } }) =>
      services.handleSheetShareableUsersFetch(users),
    ),
    takeEvery(EntryActionTypes.SHEET_PERMISSION_UPDATE, ({ payload: { id, data } }) =>
      services.updateSheetPermission(id, data),
    ),
    takeEvery(EntryActionTypes.SHEET_PERMISSION_UPDATE_HANDLE, ({ payload: { sheetPermission } }) =>
      services.handleSheetPermissionUpdate(sheetPermission),
    ),
    takeEvery(EntryActionTypes.SHEET_PERMISSION_DELETE, ({ payload: { id } }) =>
      services.deleteSheetPermission(id),
    ),
    takeEvery(EntryActionTypes.SHEET_PERMISSION_DELETE_HANDLE, ({ payload: { sheetPermission } }) =>
      services.handleSheetPermissionDelete(sheetPermission),
    ),
  ]);
}
