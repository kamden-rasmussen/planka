/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const fetchPages = () => ({
  type: EntryActionTypes.PAGES_FETCH,
  payload: {},
});

const createPage = (projectId, data) => ({
  type: EntryActionTypes.PAGE_CREATE,
  payload: {
    projectId,
    data,
  },
});

const handlePagesSettingUpdate = (data) => ({
  type: EntryActionTypes.PAGES_SETTING_UPDATE_HANDLE,
  payload: {
    data,
  },
});

const handlePageCreate = (page) => ({
  type: EntryActionTypes.PAGE_CREATE_HANDLE,
  payload: {
    page,
  },
});

const updatePage = (id, data) => ({
  type: EntryActionTypes.PAGE_UPDATE,
  payload: {
    id,
    data,
  },
});

const updatePageOpenCuts = (id, openCuts) => ({
  type: EntryActionTypes.PAGE_OPEN_CUTS_UPDATE,
  payload: {
    id,
    openCuts,
  },
});

const handlePageUpdate = (page) => ({
  type: EntryActionTypes.PAGE_UPDATE_HANDLE,
  payload: {
    page,
  },
});

const movePage = (id, parentId, index) => ({
  type: EntryActionTypes.PAGE_MOVE,
  payload: {
    id,
    parentId,
    index,
  },
});

const duplicatePage = (id) => ({
  type: EntryActionTypes.PAGE_DUPLICATE,
  payload: {
    id,
  },
});

const deletePage = (id) => ({
  type: EntryActionTypes.PAGE_DELETE,
  payload: {
    id,
  },
});

const handlePageDelete = (page) => ({
  type: EntryActionTypes.PAGE_DELETE_HANDLE,
  payload: {
    page,
  },
});

export default {
  fetchPages,
  createPage,
  handlePagesSettingUpdate,
  handlePageCreate,
  updatePage,
  updatePageOpenCuts,
  handlePageUpdate,
  movePage,
  duplicatePage,
  deletePage,
  handlePageDelete,
};
