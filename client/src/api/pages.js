/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

/* Actions */

const getPages = (headers) => socket.get('/pages', undefined, headers);

const createPage = (projectId, data, headers) =>
  socket.post(`/projects/${projectId}/pages`, data, headers);

const getPage = (id, headers) => socket.get(`/pages/${id}`, undefined, headers);

const updatePage = (id, data, headers) => socket.patch(`/pages/${id}`, data, headers);

const updatePageOpenCuts = (id, openCuts, headers) =>
  socket.put(`/pages/${id}/open-cuts`, { openCuts }, headers);

const duplicatePage = (id, data, headers) => socket.post(`/pages/${id}/duplicate`, data, headers);

const getPageShareableUsers = (id, search, headers) =>
  socket.get(`/pages/${id}/shareable-users`, search ? { search } : undefined, headers);

const deletePage = (id, headers) => socket.delete(`/pages/${id}`, undefined, headers);

export default {
  getPages,
  createPage,
  getPage,
  getPageShareableUsers,
  updatePage,
  updatePageOpenCuts,
  duplicatePage,
  deletePage,
};
