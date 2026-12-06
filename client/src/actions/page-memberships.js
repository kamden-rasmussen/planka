/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const createPageMembership = (pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_CREATE,
  payload: {
    pageMembership,
  },
});

createPageMembership.success = (localId, pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_CREATE__SUCCESS,
  payload: {
    localId,
    pageMembership,
  },
});

createPageMembership.failure = (localId, error) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handlePageMembershipCreate = (pageMembership, users) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_CREATE_HANDLE,
  payload: {
    pageMembership,
    users,
  },
});

const updatePageMembership = (id, data) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_UPDATE,
  payload: {
    id,
    data,
  },
});

updatePageMembership.success = (pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_UPDATE__SUCCESS,
  payload: {
    pageMembership,
  },
});

updatePageMembership.failure = (id, error) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_UPDATE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handlePageMembershipUpdate = (pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_UPDATE_HANDLE,
  payload: {
    pageMembership,
  },
});

const deletePageMembership = (id) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_DELETE,
  payload: {
    id,
  },
});

deletePageMembership.success = (pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_DELETE__SUCCESS,
  payload: {
    pageMembership,
  },
});

deletePageMembership.failure = (id, error) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handlePageMembershipDelete = (pageMembership) => ({
  type: ActionTypes.PAGE_MEMBERSHIP_DELETE_HANDLE,
  payload: {
    pageMembership,
  },
});

export default {
  createPageMembership,
  handlePageMembershipCreate,
  updatePageMembership,
  handlePageMembershipUpdate,
  deletePageMembership,
  handlePageMembershipDelete,
};
