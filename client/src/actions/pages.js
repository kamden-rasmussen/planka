/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const fetchPages = () => ({
  type: ActionTypes.PAGES_FETCH,
  payload: {},
});

fetchPages.success = (pages, pageMemberships, projects, projectManagers, users) => ({
  type: ActionTypes.PAGES_FETCH__SUCCESS,
  payload: {
    pages,
    pageMemberships,
    projects,
    projectManagers,
    users,
  },
});

fetchPages.failure = (error) => ({
  type: ActionTypes.PAGES_FETCH__FAILURE,
  payload: {
    error,
  },
});

const fetchPage = (id) => ({
  type: ActionTypes.PAGE_FETCH,
  payload: {
    id,
  },
});

fetchPage.success = (page, pageMemberships, users) => ({
  type: ActionTypes.PAGE_FETCH__SUCCESS,
  payload: {
    page,
    pageMemberships,
    users,
  },
});

fetchPage.failure = (id, error, isNotFound) => ({
  type: ActionTypes.PAGE_FETCH__FAILURE,
  payload: {
    id,
    error,
    isNotFound,
  },
});

const createPage = (page) => ({
  type: ActionTypes.PAGE_CREATE,
  payload: {
    page,
  },
});

createPage.success = (localId, page, pageMemberships) => ({
  type: ActionTypes.PAGE_CREATE__SUCCESS,
  payload: {
    localId,
    page,
    pageMemberships,
  },
});

createPage.failure = (localId, error) => ({
  type: ActionTypes.PAGE_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handlePageCreate = (page) => ({
  type: ActionTypes.PAGE_CREATE_HANDLE,
  payload: {
    page,
  },
});

const updatePage = (id, data) => ({
  type: ActionTypes.PAGE_UPDATE,
  payload: {
    id,
    data,
  },
});

updatePage.success = (page) => ({
  type: ActionTypes.PAGE_UPDATE__SUCCESS,
  payload: {
    page,
  },
});

updatePage.failure = (id, error, prevData) => ({
  type: ActionTypes.PAGE_UPDATE__FAILURE,
  payload: {
    id,
    error,
    prevData,
  },
});

const handlePageUpdate = (page) => ({
  type: ActionTypes.PAGE_UPDATE_HANDLE,
  payload: {
    page,
  },
});

const duplicatePage = (id) => ({
  type: ActionTypes.PAGE_DUPLICATE,
  payload: {
    id,
  },
});

duplicatePage.success = (page, pages, pageMemberships) => ({
  type: ActionTypes.PAGE_DUPLICATE__SUCCESS,
  payload: {
    page,
    pages,
    pageMemberships,
  },
});

duplicatePage.failure = (id, error) => ({
  type: ActionTypes.PAGE_DUPLICATE__FAILURE,
  payload: {
    id,
    error,
  },
});

const deletePage = (id) => ({
  type: ActionTypes.PAGE_DELETE,
  payload: {
    id,
  },
});

deletePage.success = (page) => ({
  type: ActionTypes.PAGE_DELETE__SUCCESS,
  payload: {
    page,
  },
});

deletePage.failure = (id, error) => ({
  type: ActionTypes.PAGE_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handlePageDelete = (page) => ({
  type: ActionTypes.PAGE_DELETE_HANDLE,
  payload: {
    page,
  },
});

export default {
  fetchPages,
  fetchPage,
  createPage,
  handlePageCreate,
  updatePage,
  handlePageUpdate,
  duplicatePage,
  deletePage,
  handlePageDelete,
};
