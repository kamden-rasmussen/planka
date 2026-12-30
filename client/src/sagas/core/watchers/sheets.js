/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* sheetsWatchers() {
  yield all([
    takeEvery(EntryActionTypes.SHEETS_FETCH, () => services.fetchSheets()),
    takeEvery(EntryActionTypes.SHEET_CREATE, ({ payload: { projectId, data } }) =>
      services.createSheet(projectId, data),
    ),
    takeEvery(EntryActionTypes.SHEET_CREATE_HANDLE, ({ payload: { sheet } }) =>
      services.handleSheetCreate(sheet),
    ),
    takeEvery(EntryActionTypes.SHEET_UPDATE, ({ payload: { id, data } }) =>
      services.updateSheet(id, data),
    ),
    takeEvery(EntryActionTypes.SHEET_TABS_REORDER, ({ payload: { id, tabIds } }) =>
      services.reorderSheetTabs(id, tabIds),
    ),
    takeEvery(EntryActionTypes.SHEET_UPDATE_HANDLE, ({ payload: { sheet } }) =>
      services.handleSheetUpdate(sheet),
    ),
    takeEvery(EntryActionTypes.SHEET_DUPLICATE, ({ payload: { id, data } }) =>
      services.duplicateSheet(id, data),
    ),
    takeEvery(EntryActionTypes.SHEET_DELETE, ({ payload: { id } }) => services.deleteSheet(id)),
    takeEvery(EntryActionTypes.SHEET_DELETE_HANDLE, ({ payload: { sheet } }) =>
      services.handleSheetDelete(sheet),
    ),
  ]);
}
