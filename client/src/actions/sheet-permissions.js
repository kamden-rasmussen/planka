/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const createSheetPermission = (sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_CREATE,
  payload: {
    sheetPermission,
  },
});

createSheetPermission.success = (localId, sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_CREATE__SUCCESS,
  payload: {
    localId,
    sheetPermission,
  },
});

createSheetPermission.failure = (localId, error) => ({
  type: ActionTypes.SHEET_PERMISSION_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handleSheetPermissionCreate = (sheetPermission, users) => ({
  type: ActionTypes.SHEET_PERMISSION_CREATE_HANDLE,
  payload: {
    sheetPermission,
    users,
  },
});

const handleSheetShareableUsersFetch = (users) => ({
  type: ActionTypes.SHEET_SHAREABLE_USERS_FETCH_HANDLE,
  payload: {
    users,
  },
});

const updateSheetPermission = (id, data) => ({
  type: ActionTypes.SHEET_PERMISSION_UPDATE,
  payload: {
    id,
    data,
  },
});

updateSheetPermission.success = (sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_UPDATE__SUCCESS,
  payload: {
    sheetPermission,
  },
});

updateSheetPermission.failure = (id, error, prevData) => ({
  type: ActionTypes.SHEET_PERMISSION_UPDATE__FAILURE,
  payload: {
    id,
    error,
    prevData,
  },
});

const handleSheetPermissionUpdate = (sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_UPDATE_HANDLE,
  payload: {
    sheetPermission,
  },
});

const deleteSheetPermission = (id) => ({
  type: ActionTypes.SHEET_PERMISSION_DELETE,
  payload: {
    id,
  },
});

deleteSheetPermission.success = (sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_DELETE__SUCCESS,
  payload: {
    sheetPermission,
  },
});

deleteSheetPermission.failure = (id, error) => ({
  type: ActionTypes.SHEET_PERMISSION_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handleSheetPermissionDelete = (sheetPermission) => ({
  type: ActionTypes.SHEET_PERMISSION_DELETE_HANDLE,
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
