/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import omit from 'lodash/omit';
import pick from 'lodash/pick';
import { call, put, select, take } from 'redux-saga/effects';

import { goToSheet, goToSheets } from './router';
import request from '../request';
import selectors from '../../../selectors';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';
import { setPendingImport } from '../../../utils/sheet-import';
import ActionTypes from '../../../constants/ActionTypes';
import ErrorCodes from '../../../constants/ErrorCodes';

export function* fetchSheets() {
  yield put(actions.fetchSheets());

  let sheets;
  let sheetPermissions;
  let projects;
  let projectManagers;
  let boards;
  let users;
  let boardMembersCanReadSheets;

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
      boards,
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

// data: { name, boardId?, templateSheetId?, includeRows?, csv? }. `csv` (a parsed table) is not
// sent: it builds the initial document of the new sheet on the client.
export function* createSheet(projectId, data) {
  const localId = yield call(createLocalId);

  const { csv, ...serverData } = data;

  const nextData = {
    ...serverData,
    position: yield select(selectors.selectNextSheetPosition, projectId),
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
    setPendingImport(sheet.id, csv);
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

export function* handleSheetUpdate(sheet) {
  yield put(actions.handleSheetUpdate(sheet));
}

export function* duplicateSheet(id, data = {}) {
  yield put(actions.duplicateSheet(id));

  let sheet;

  try {
    ({ item: sheet } = yield call(request, api.duplicateSheet, id, data));
  } catch (error) {
    yield put(actions.duplicateSheet.failure(id, error));
    return;
  }

  yield put(actions.duplicateSheet.success(sheet));
  yield call(goToSheet, sheet.id);
}

function* leaveSheetIfInside(id) {
  const { sheetId } = yield select(selectors.selectPath);

  if (sheetId === id) {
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
  handleSheetUpdate,
  duplicateSheet,
  deleteSheet,
  handleSheetDelete,
};
