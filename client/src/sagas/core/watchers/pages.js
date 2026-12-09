/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* pagesWatchers() {
  yield all([
    takeEvery(EntryActionTypes.PAGES_FETCH, () => services.fetchPages()),
    takeEvery(EntryActionTypes.PAGE_CREATE, ({ payload: { projectId, data } }) =>
      services.createPage(projectId, data),
    ),
    takeEvery(EntryActionTypes.PAGES_SETTING_UPDATE_HANDLE, ({ payload: { data } }) =>
      services.handlePagesSettingUpdate(data),
    ),
    takeEvery(EntryActionTypes.PAGE_CREATE_HANDLE, ({ payload: { page } }) =>
      services.handlePageCreate(page),
    ),
    takeEvery(EntryActionTypes.PAGE_UPDATE, ({ payload: { id, data } }) =>
      services.updatePage(id, data),
    ),
    takeEvery(EntryActionTypes.PAGE_OPEN_CUTS_UPDATE, ({ payload: { id, openCuts } }) =>
      services.updatePageOpenCuts(id, openCuts),
    ),
    takeEvery(EntryActionTypes.PAGE_UPDATE_HANDLE, ({ payload: { page } }) =>
      services.handlePageUpdate(page),
    ),
    takeEvery(EntryActionTypes.PAGE_MOVE, ({ payload: { id, parentId, index } }) =>
      services.movePage(id, parentId, index),
    ),
    takeEvery(EntryActionTypes.PAGE_DUPLICATE, ({ payload: { id } }) => services.duplicatePage(id)),
    takeEvery(EntryActionTypes.PAGE_DELETE, ({ payload: { id } }) => services.deletePage(id)),
    takeEvery(EntryActionTypes.PAGE_DELETE_HANDLE, ({ payload: { page } }) =>
      services.handlePageDelete(page),
    ),
  ]);
}
