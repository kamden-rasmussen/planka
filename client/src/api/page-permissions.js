/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const createPagePermission = (pageId, data, headers) =>
  socket.post(`/pages/${pageId}/permissions`, data, headers);

const updatePagePermission = (id, data, headers) =>
  socket.patch(`/page-permissions/${id}`, data, headers);

const deletePagePermission = (id, headers) =>
  socket.delete(`/page-permissions/${id}`, undefined, headers);

export default {
  createPagePermission,
  updatePagePermission,
  deletePagePermission,
};
