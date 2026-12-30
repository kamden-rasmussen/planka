/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const getSheets = (headers) => socket.get('/sheets', undefined, headers);

const createSheet = (projectId, data, headers) =>
  socket.post(`/projects/${projectId}/sheets`, data, headers);

const getSheet = (id, headers) => socket.get(`/sheets/${id}`, undefined, headers);

const updateSheet = (id, data, headers) => socket.patch(`/sheets/${id}`, data, headers);

const updateSheetTabOrder = (id, ids, headers) =>
  socket.post(`/sheets/${id}/tab-order`, { ids }, headers);

const duplicateSheet = (id, data, headers) => socket.post(`/sheets/${id}/duplicate`, data, headers);

const getSheetShareableUsers = (id, search, headers) =>
  socket.get(`/sheets/${id}/shareable-users`, search ? { search } : undefined, headers);

const deleteSheet = (id, headers) => socket.delete(`/sheets/${id}`, undefined, headers);

const applySheetOperations = (id, operations, headers) =>
  socket.post(`/sheets/${id}/operations`, { operations }, headers);

export default {
  getSheets,
  createSheet,
  getSheet,
  getSheetShareableUsers,
  updateSheet,
  updateSheetTabOrder,
  duplicateSheet,
  deleteSheet,
  applySheetOperations,
};
