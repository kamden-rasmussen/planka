/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

const fetchSheets = () => ({
  type: EntryActionTypes.SHEETS_FETCH,
  payload: {},
});

const createSheet = (projectId, data) => ({
  type: EntryActionTypes.SHEET_CREATE,
  payload: {
    projectId,
    data,
  },
});

const handleSheetCreate = (sheet) => ({
  type: EntryActionTypes.SHEET_CREATE_HANDLE,
  payload: {
    sheet,
  },
});

const updateSheet = (id, data) => ({
  type: EntryActionTypes.SHEET_UPDATE,
  payload: {
    id,
    data,
  },
});

const reorderSheetTabs = (id, tabIds) => ({
  type: EntryActionTypes.SHEET_TABS_REORDER,
  payload: {
    id,
    tabIds,
  },
});

const handleSheetUpdate = (sheet) => ({
  type: EntryActionTypes.SHEET_UPDATE_HANDLE,
  payload: {
    sheet,
  },
});

const duplicateSheet = (id, data) => ({
  type: EntryActionTypes.SHEET_DUPLICATE,
  payload: {
    id,
    data,
  },
});

const deleteSheet = (id) => ({
  type: EntryActionTypes.SHEET_DELETE,
  payload: {
    id,
  },
});

const handleSheetDelete = (sheet) => ({
  type: EntryActionTypes.SHEET_DELETE_HANDLE,
  payload: {
    sheet,
  },
});

export default {
  fetchSheets,
  createSheet,
  handleSheetCreate,
  updateSheet,
  reorderSheetTabs,
  handleSheetUpdate,
  duplicateSheet,
  deleteSheet,
  handleSheetDelete,
};
