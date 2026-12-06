/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const createPageMembership = (pageId, data, headers) =>
  socket.post(`/pages/${pageId}/memberships`, data, headers);

const updatePageMembership = (id, data, headers) =>
  socket.patch(`/page-memberships/${id}`, data, headers);

const deletePageMembership = (id, headers) =>
  socket.delete(`/page-memberships/${id}`, undefined, headers);

export default {
  createPageMembership,
  updatePageMembership,
  deletePageMembership,
};
