/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import omit from 'lodash/omit';
import pick from 'lodash/pick';
import toast from 'react-hot-toast';
import { call, put, select, take } from 'redux-saga/effects';

import { goToSheet, goToSheets } from './router';
import request from '../request';
import selectors from '../../../selectors';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';
import { buildColumnOperations, buildRowBatches } from '../../../utils/sheet-import';
import ActionTypes from '../../../constants/ActionTypes';
import ErrorCodes from '../../../constants/ErrorCodes';
import ToastTypes from '../../../constants/ToastTypes';

export function* fetchSheets() {
  yield put(actions.fetchSheets());

  let sheets;
  let sheetPermissions;
  let projects;
  let projectManagers;
  let boards;
  let users;
  let boardMembersCanReadSheets;
  let boardMembers;

  try {
    ({
      items: sheets,
      included: {
        sheetPermissions,
        projects,
        projectManagers,
        boards,
        users,
        boardMembersCanReadPages: boardMembersCanReadSheets,
        boardMembers,
      },
    } = yield call(request, api.getSheets));
  } catch (error) {
    yield put(actions.fetchSheets.failure(error));
    return;
  }

  yield put(
    actions.fetchSheets.success(
      sheets,
      sheetPermissions,
      projects,
      projectManagers,
      users,
      boards.map((board) => ({
        ...board,
        pageMemberUserIds: (boardMembers && boardMembers[board.id]) || [],
      })),
      boardMembersCanReadSheets,
    ),
  );
}

export function* fetchSheet(id) {
  yield put(actions.fetchSheet(id));

  let sheet;
  let sheetPermissions;
  let users;
  let data;

  try {
    ({
      item: sheet,
      included: { sheetPermissions, users, data },
    } = yield call(request, api.getSheet, id));
  } catch (error) {
    yield put(actions.fetchSheet.failure(id, error, error.code === ErrorCodes.NOT_FOUND));
    return;
  }

  yield put(actions.fetchSheet.success(sheet, sheetPermissions, users, data));
}

export function* fetchSheetsForCurrentLocation(isReconnect = false) {
  const isSheetsFetched = yield select(selectors.selectIsSheetsFetched);

  if (isReconnect) {
    if (isSheetsFetched) {
      yield call(fetchSheets);
    }
  }

  const isSheetsAppActive = yield select(selectors.selectIsSheetsAppActive);

  if (!isSheetsAppActive) {
    return;
  }

  if (!isReconnect) {
    const isSheetsFetching = yield select(selectors.selectIsSheetsFetching);

    if (isSheetsFetching) {
      yield take([ActionTypes.SHEETS_FETCH__SUCCESS, ActionTypes.SHEETS_FETCH__FAILURE]);
    } else if (!isSheetsFetched) {
      yield call(fetchSheets);
    }
  }

  const { sheetId } = yield select(selectors.selectPath);

  if (sheetId) {
    const sheet = yield select(selectors.selectSheetById, sheetId);

    if (sheet.isPersisted && (isReconnect || sheet.isFetching === null)) {
      yield call(fetchSheet, sheetId);
    }
  }
}

// Writes a parsed CSV table into the new sheet through the operations endpoint: the columns first
// (their ids are needed by the rows), then the rows in batches
function* importCsv(sheetId, table) {
  const columnOperations = buildColumnOperations(table);

  if (columnOperations.length === 0) {
    return;
  }

  const {
    included: { results },
  } = yield call(request, api.applySheetOperations, sheetId, columnOperations);

  const columnIds = [...results].sort((a, b) => a.index - b.index).map((result) => result.columnId);

  const rowBatches = buildRowBatches(table, columnIds);

  for (let i = 0; i < rowBatches.length; i += 1) {
    yield call(request, api.applySheetOperations, sheetId, rowBatches[i]);
  }
}

// data: { name, boardId?, templateSheetId?, includeRows?, csv? }. `csv` (a parsed table) is not
// sent to the server: it is written into the new sheet through the operations endpoint.
export function* createSheet(projectId, data) {
  const localId = yield call(createLocalId);

  const { csv, ...serverData } = data;

  // A tab comes with its position among the tabs of its sheet
  const nextData = {
    ...serverData,
    position:
      serverData.position === undefined
        ? yield select(selectors.selectNextSheetPosition, projectId)
        : serverData.position,
  };

  const currentUserId = yield select(selectors.selectCurrentUserId);

  yield put(
    actions.createSheet({
      data: null,
      boardId: null,
      ...omit(nextData, ['templateSheetId', 'includeRows']),
      projectId,
      id: localId,
      ownerUserId: currentUserId,
    }),
  );

  let sheet;
  try {
    ({ item: sheet } = yield call(request, api.createSheet, projectId, nextData));
  } catch (error) {
    yield put(actions.createSheet.failure(localId, error));
    return;
  }

  if (csv) {
    try {
      yield call(importCsv, sheet.id, csv);
    } catch (error) {
      yield call(toast, {
        type: ToastTypes.SHEET_IMPORT_FAILED,
      });
    }
  }

  yield put(actions.createSheet.success(localId, sheet));
  yield call(goToSheet, sheet.id);
}

export function* handleSheetCreate(sheet) {
  yield put(actions.handleSheetCreate(sheet));
}

export function* updateSheet(id, data) {
  const prevSheet = yield select(selectors.selectSheetById, id);
  const localData = omit(data, ['fromCollab', 'docSnapshot']);
  const prevData = prevSheet ? pick(prevSheet, Object.keys(localData)) : undefined;

  yield put(actions.updateSheet(id, localData));

  let sheet;
  try {
    ({ item: sheet } = yield call(request, api.updateSheet, id, data));
  } catch (error) {
    yield put(actions.updateSheet.failure(id, error, prevData));
    return;
  }

  yield put(actions.updateSheet.success(sheet));
}

// `tabIds`: the sheet and its tabs, in their new order
export function* reorderSheetTabs(id, tabIds) {
  const changes = [];

  // eslint-disable-next-line no-restricted-syntax
  for (const [index, tabId] of tabIds.entries()) {
    const key = tabId === id ? 'tabPosition' : 'position';
    const prevSheet = yield select(selectors.selectSheetById, tabId);

    // The numbering the server gives them
    const data = { [key]: (index + 1) * 65536 };
    changes.push({ tabId, data, prevData: prevSheet ? pick(prevSheet, key) : undefined });
  }

  // eslint-disable-next-line no-restricted-syntax
  for (const { tabId, data } of changes) {
    yield put(actions.updateSheet(tabId, data));
  }

  let sheets;
  try {
    ({ items: sheets } = yield call(request, api.updateSheetTabOrder, id, tabIds));
  } catch (error) {
    // eslint-disable-next-line no-restricted-syntax
    for (const { tabId, prevData } of changes) {
      yield put(actions.updateSheet.failure(tabId, error, prevData));
    }

    return;
  }

  // eslint-disable-next-line no-restricted-syntax
  for (const sheet of sheets) {
    yield put(actions.updateSheet.success(sheet));
  }
}

export function* handleSheetUpdate(sheet) {
  yield put(actions.handleSheetUpdate(sheet));
}

export function* duplicateSheet(id, data = {}) {
  yield put(actions.duplicateSheet(id));

  let sheet;
  let sheets;

  try {
    ({
      item: sheet,
      included: { sheets = [] },
    } = yield call(request, api.duplicateSheet, id, data));
  } catch (error) {
    yield put(actions.duplicateSheet.failure(id, error));
    return;
  }

  yield put(actions.duplicateSheet.success(sheet, sheets));
  yield call(goToSheet, sheet.id);
}

// Leaving a deleted tab goes to its sheet, leaving a deleted sheet (or one of its tabs) goes home
function* leaveSheetIfInside(id) {
  const { sheetId } = yield select(selectors.selectPath);

  if (!sheetId) {
    return;
  }

  const currentSheet = yield select(selectors.selectSheetById, sheetId);
  const isInside = sheetId === id || (!!currentSheet && currentSheet.parentId === id);

  if (!isInside) {
    return;
  }

  const sheet = yield select(selectors.selectSheetById, id);

  if (sheet && sheet.isTab && sheet.parentId) {
    yield call(goToSheet, sheet.parentId);
  } else {
    yield call(goToSheets);
  }
}

export function* deleteSheet(id) {
  yield call(leaveSheetIfInside, id);
  yield put(actions.deleteSheet(id));

  let sheet;
  try {
    ({ item: sheet } = yield call(request, api.deleteSheet, id));
  } catch (error) {
    yield put(actions.deleteSheet.failure(id, error));
    return;
  }

  yield put(actions.deleteSheet.success(sheet));
}

export function* handleSheetDelete(sheet) {
  yield call(leaveSheetIfInside, sheet.id);
  yield put(actions.handleSheetDelete(sheet));
}

export default {
  fetchSheets,
  fetchSheet,
  fetchSheetsForCurrentLocation,
  createSheet,
  handleSheetCreate,
  updateSheet,
  reorderSheetTabs,
  handleSheetUpdate,
  duplicateSheet,
  deleteSheet,
  handleSheetDelete,
};
