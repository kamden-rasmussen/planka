/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const createSheetPermission = (sheetId, data, headers) =>
  socket.post(`/sheets/${sheetId}/permissions`, data, headers);

const updateSheetPermission = (id, data, headers) =>
  socket.patch(`/sheet-permissions/${id}`, data, headers);

const deleteSheetPermission = (id, headers) =>
  socket.delete(`/sheet-permissions/${id}`, undefined, headers);

export default {
  createSheetPermission,
  updateSheetPermission,
  deleteSheetPermission,
};
