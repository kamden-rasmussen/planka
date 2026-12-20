/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const getPageComments = (pageId, headers) =>
  socket.get(`/pages/${pageId}/comments`, undefined, headers);

const createPageComment = (pageId, data, headers) =>
  socket.post(`/pages/${pageId}/comments`, data, headers);

const updatePageComment = (id, data, headers) =>
  socket.patch(`/page-comments/${id}`, data, headers);

const deletePageComment = (id, headers) =>
  socket.delete(`/page-comments/${id}`, undefined, headers);

export default {
  getPageComments,
  createPageComment,
  updatePageComment,
  deletePageComment,
};
