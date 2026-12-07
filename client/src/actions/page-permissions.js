/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const createPagePermission = (pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_CREATE,
  payload: {
    pagePermission,
  },
});

createPagePermission.success = (localId, pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_CREATE__SUCCESS,
  payload: {
    localId,
    pagePermission,
  },
});

createPagePermission.failure = (localId, error) => ({
  type: ActionTypes.PAGE_PERMISSION_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handlePagePermissionCreate = (pagePermission, users) => ({
  type: ActionTypes.PAGE_PERMISSION_CREATE_HANDLE,
  payload: {
    pagePermission,
    users,
  },
});

const handlePageShareableUsersFetch = (users) => ({
  type: ActionTypes.PAGE_SHAREABLE_USERS_FETCH_HANDLE,
  payload: {
    users,
  },
});

const updatePagePermission = (id, data) => ({
  type: ActionTypes.PAGE_PERMISSION_UPDATE,
  payload: {
    id,
    data,
  },
});

updatePagePermission.success = (pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_UPDATE__SUCCESS,
  payload: {
    pagePermission,
  },
});

updatePagePermission.failure = (id, error, prevData) => ({
  type: ActionTypes.PAGE_PERMISSION_UPDATE__FAILURE,
  payload: {
    id,
    error,
    prevData,
  },
});

const handlePagePermissionUpdate = (pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_UPDATE_HANDLE,
  payload: {
    pagePermission,
  },
});

const deletePagePermission = (id) => ({
  type: ActionTypes.PAGE_PERMISSION_DELETE,
  payload: {
    id,
  },
});

deletePagePermission.success = (pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_DELETE__SUCCESS,
  payload: {
    pagePermission,
  },
});

deletePagePermission.failure = (id, error) => ({
  type: ActionTypes.PAGE_PERMISSION_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handlePagePermissionDelete = (pagePermission) => ({
  type: ActionTypes.PAGE_PERMISSION_DELETE_HANDLE,
  payload: {
    pagePermission,
  },
});

export default {
  createPagePermission,
  handlePagePermissionCreate,
  handlePageShareableUsersFetch,
  updatePagePermission,
  handlePagePermissionUpdate,
  deletePagePermission,
  handlePagePermissionDelete,
};
