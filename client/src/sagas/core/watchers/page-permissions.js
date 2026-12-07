/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* pagePermissionsWatchers() {
  yield all([
    takeEvery(EntryActionTypes.PAGE_PERMISSION_CREATE, ({ payload: { pageId, data } }) =>
      services.createPagePermission(pageId, data),
    ),
    takeEvery(
      EntryActionTypes.PAGE_PERMISSION_CREATE_HANDLE,
      ({ payload: { pagePermission, users } }) =>
        services.handlePagePermissionCreate(pagePermission, users),
    ),
    takeEvery(EntryActionTypes.PAGE_SHAREABLE_USERS_FETCH_HANDLE, ({ payload: { users } }) =>
      services.handlePageShareableUsersFetch(users),
    ),
    takeEvery(EntryActionTypes.PAGE_PERMISSION_UPDATE, ({ payload: { id, data } }) =>
      services.updatePagePermission(id, data),
    ),
    takeEvery(EntryActionTypes.PAGE_PERMISSION_UPDATE_HANDLE, ({ payload: { pagePermission } }) =>
      services.handlePagePermissionUpdate(pagePermission),
    ),
    takeEvery(EntryActionTypes.PAGE_PERMISSION_DELETE, ({ payload: { id } }) =>
      services.deletePagePermission(id),
    ),
    takeEvery(EntryActionTypes.PAGE_PERMISSION_DELETE_HANDLE, ({ payload: { pagePermission } }) =>
      services.handlePagePermissionDelete(pagePermission),
    ),
  ]);
}
