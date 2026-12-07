/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const createSheetPermission = (sheetId, data) => ({
  type: EntryActionTypes.SHEET_PERMISSION_CREATE,
  payload: {
    sheetId,
    data,
  },
});

const handleSheetPermissionCreate = (sheetPermission, users) => ({
  type: EntryActionTypes.SHEET_PERMISSION_CREATE_HANDLE,
  payload: {
    sheetPermission,
    users,
  },
});

const handleSheetShareableUsersFetch = (users) => ({
  type: EntryActionTypes.SHEET_SHAREABLE_USERS_FETCH_HANDLE,
  payload: {
    users,
  },
});

const updateSheetPermission = (id, data) => ({
  type: EntryActionTypes.SHEET_PERMISSION_UPDATE,
  payload: {
    id,
    data,
  },
});

const handleSheetPermissionUpdate = (sheetPermission) => ({
  type: EntryActionTypes.SHEET_PERMISSION_UPDATE_HANDLE,
  payload: {
    sheetPermission,
  },
});

const deleteSheetPermission = (id) => ({
  type: EntryActionTypes.SHEET_PERMISSION_DELETE,
  payload: {
    id,
  },
});

const handleSheetPermissionDelete = (sheetPermission) => ({
  type: EntryActionTypes.SHEET_PERMISSION_DELETE_HANDLE,
  payload: {
    sheetPermission,
  },
});

export default {
  createSheetPermission,
  handleSheetPermissionCreate,
  handleSheetShareableUsersFetch,
  updateSheetPermission,
  handleSheetPermissionUpdate,
  deleteSheetPermission,
  handleSheetPermissionDelete,
};
