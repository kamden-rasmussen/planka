/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const createPageMembership = (pageId, data) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_CREATE,
  payload: {
    pageId,
    data,
  },
});

const handlePageMembershipCreate = (pageMembership, users) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_CREATE_HANDLE,
  payload: {
    pageMembership,
    users,
  },
});

const updatePageMembership = (id, data) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_UPDATE,
  payload: {
    id,
    data,
  },
});

const handlePageMembershipUpdate = (pageMembership) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_UPDATE_HANDLE,
  payload: {
    pageMembership,
  },
});

const deletePageMembership = (id) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_DELETE,
  payload: {
    id,
  },
});

const handlePageMembershipDelete = (pageMembership) => ({
  type: EntryActionTypes.PAGE_MEMBERSHIP_DELETE_HANDLE,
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
