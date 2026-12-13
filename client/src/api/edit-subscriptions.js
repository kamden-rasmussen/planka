/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

// The current user's edit notification switch of a page or sheet (`type`: 'page' or 'sheet')
const getEditSubscription = (type, id, headers) =>
  socket.get(`/${type}s/${id}/edit-subscription`, undefined, headers);

const updateEditSubscription = (type, id, data, headers) =>
  socket.put(`/${type}s/${id}/edit-subscription`, data, headers);

export default {
  getEditSubscription,
  updateEditSubscription,
};
