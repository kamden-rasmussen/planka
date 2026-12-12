/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

const fetchSheets = () => ({
  type: ActionTypes.SHEETS_FETCH,
  payload: {},
});

fetchSheets.success = (
  sheets,
  sheetPermissions,
  projects,
  projectManagers,
  users,
  boards,
  boardMembersCanReadSheets,
) => ({
  type: ActionTypes.SHEETS_FETCH__SUCCESS,
  payload: {
    sheets,
    sheetPermissions,
    projects,
    projectManagers,
    users,
    boards,
    boardMembersCanReadSheets,
  },
});

fetchSheets.failure = (error) => ({
  type: ActionTypes.SHEETS_FETCH__FAILURE,
  payload: {
    error,
  },
});

const fetchSheet = (id) => ({
  type: ActionTypes.SHEET_FETCH,
  payload: {
    id,
  },
});

fetchSheet.success = (sheet, sheetPermissions, users, data) => ({
  type: ActionTypes.SHEET_FETCH__SUCCESS,
  payload: {
    sheet,
    sheetPermissions,
    users,
    data,
  },
});

fetchSheet.failure = (id, error, isNotFound) => ({
  type: ActionTypes.SHEET_FETCH__FAILURE,
  payload: {
    id,
    error,
    isNotFound,
  },
});

const createSheet = (sheet) => ({
  type: ActionTypes.SHEET_CREATE,
  payload: {
    sheet,
  },
});

createSheet.success = (localId, sheet) => ({
  type: ActionTypes.SHEET_CREATE__SUCCESS,
  payload: {
    localId,
    sheet,
  },
});

createSheet.failure = (localId, error) => ({
  type: ActionTypes.SHEET_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handleSheetCreate = (sheet) => ({
  type: ActionTypes.SHEET_CREATE_HANDLE,
  payload: {
    sheet,
  },
});

const updateSheet = (id, data) => ({
  type: ActionTypes.SHEET_UPDATE,
  payload: {
    id,
    data,
  },
});

updateSheet.success = (sheet) => ({
  type: ActionTypes.SHEET_UPDATE__SUCCESS,
  payload: {
    sheet,
  },
});

updateSheet.failure = (id, error, prevData) => ({
  type: ActionTypes.SHEET_UPDATE__FAILURE,
  payload: {
    id,
    error,
    prevData,
  },
});

const handleSheetUpdate = (sheet) => ({
  type: ActionTypes.SHEET_UPDATE_HANDLE,
  payload: {
    sheet,
  },
});

const duplicateSheet = (id) => ({
  type: ActionTypes.SHEET_DUPLICATE,
  payload: {
    id,
  },
});

duplicateSheet.success = (sheet, sheets = []) => ({
  type: ActionTypes.SHEET_DUPLICATE__SUCCESS,
  payload: {
    sheet,
    sheets, // the copies of its tabs
  },
});

duplicateSheet.failure = (id, error) => ({
  type: ActionTypes.SHEET_DUPLICATE__FAILURE,
  payload: {
    id,
    error,
  },
});

const deleteSheet = (id) => ({
  type: ActionTypes.SHEET_DELETE,
  payload: {
    id,
  },
});

deleteSheet.success = (sheet) => ({
  type: ActionTypes.SHEET_DELETE__SUCCESS,
  payload: {
    sheet,
  },
});

deleteSheet.failure = (id, error) => ({
  type: ActionTypes.SHEET_DELETE__FAILURE,
  payload: {
    id,
    error,
  },
});

const handleSheetDelete = (sheet) => ({
  type: ActionTypes.SHEET_DELETE_HANDLE,
  payload: {
    sheet,
  },
});

export default {
  fetchSheets,
  fetchSheet,
  createSheet,
  handleSheetCreate,
  updateSheet,
  handleSheetUpdate,
  duplicateSheet,
  deleteSheet,
  handleSheetDelete,
};
