/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

const createCardLink = (cardId, data, headers) =>
  socket.post(`/cards/${cardId}/card-links`, data, headers);

const deleteCardLink = (id, headers) => socket.delete(`/card-links/${id}`, undefined, headers);

const getPageLinkedCards = (pageId, headers) =>
  socket.get(`/pages/${pageId}/linked-cards`, undefined, headers);

const getSheetLinkedCards = (sheetId, headers) =>
  socket.get(`/sheets/${sheetId}/linked-cards`, undefined, headers);

export default {
  createCardLink,
  deleteCardLink,
  getPageLinkedCards,
  getSheetLinkedCards,
};
