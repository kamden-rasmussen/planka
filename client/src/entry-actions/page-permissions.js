/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const createPagePermission = (pageId, data) => ({
  type: EntryActionTypes.PAGE_PERMISSION_CREATE,
  payload: {
    pageId,
    data,
  },
});

const handlePagePermissionCreate = (pagePermission, users) => ({
  type: EntryActionTypes.PAGE_PERMISSION_CREATE_HANDLE,
  payload: {
    pagePermission,
    users,
  },
});

const handlePageShareableUsersFetch = (users) => ({
  type: EntryActionTypes.PAGE_SHAREABLE_USERS_FETCH_HANDLE,
  payload: {
    users,
  },
});

const updatePagePermission = (id, data) => ({
  type: EntryActionTypes.PAGE_PERMISSION_UPDATE,
  payload: {
    id,
    data,
  },
});

const handlePagePermissionUpdate = (pagePermission) => ({
  type: EntryActionTypes.PAGE_PERMISSION_UPDATE_HANDLE,
  payload: {
    pagePermission,
  },
});

const deletePagePermission = (id) => ({
  type: EntryActionTypes.PAGE_PERMISSION_DELETE,
  payload: {
    id,
  },
});

const handlePagePermissionDelete = (pagePermission) => ({
  type: EntryActionTypes.PAGE_PERMISSION_DELETE_HANDLE,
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
