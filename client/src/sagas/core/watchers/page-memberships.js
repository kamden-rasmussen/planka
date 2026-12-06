/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* pageMembershipsWatchers() {
  yield all([
    takeEvery(EntryActionTypes.PAGE_MEMBERSHIP_CREATE, ({ payload: { pageId, data } }) =>
      services.createPageMembership(pageId, data),
    ),
    takeEvery(
      EntryActionTypes.PAGE_MEMBERSHIP_CREATE_HANDLE,
      ({ payload: { pageMembership, users } }) =>
        services.handlePageMembershipCreate(pageMembership, users),
    ),
    takeEvery(EntryActionTypes.PAGE_MEMBERSHIP_UPDATE, ({ payload: { id, data } }) =>
      services.updatePageMembership(id, data),
    ),
    takeEvery(EntryActionTypes.PAGE_MEMBERSHIP_UPDATE_HANDLE, ({ payload: { pageMembership } }) =>
      services.handlePageMembershipUpdate(pageMembership),
    ),
    takeEvery(EntryActionTypes.PAGE_MEMBERSHIP_DELETE, ({ payload: { id } }) =>
      services.deletePageMembership(id),
    ),
    takeEvery(EntryActionTypes.PAGE_MEMBERSHIP_DELETE_HANDLE, ({ payload: { pageMembership } }) =>
      services.handlePageMembershipDelete(pageMembership),
    ),
  ]);
}
