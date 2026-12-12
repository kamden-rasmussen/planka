/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import ActionTypes from '../constants/ActionTypes';

// Replaces the links of the cards (those the current user can read the target of)
const loadCardLinks = (cardIds, cardLinks) => ({
  type: ActionTypes.CARD_LINKS_LOAD,
  payload: {
    cardIds,
    cardLinks,
  },
});

const createCardLink = (cardLink) => ({
  type: ActionTypes.CARD_LINK_CREATE,
  payload: {
    cardLink,
  },
});

createCardLink.success = (localId, cardLink) => ({
  type: ActionTypes.CARD_LINK_CREATE__SUCCESS,
  payload: {
    localId,
    cardLink,
  },
});

createCardLink.failure = (localId, error) => ({
  type: ActionTypes.CARD_LINK_CREATE__FAILURE,
  payload: {
    localId,
    error,
  },
});

const handleCardLinkCreate = (cardLink) => ({
  type: ActionTypes.CARD_LINK_CREATE_HANDLE,
  payload: {
    cardLink,
  },
});

const deleteCardLink = (id) => ({
  type: ActionTypes.CARD_LINK_DELETE,
  payload: {
    id,
  },
});

deleteCardLink.success = (cardLink) => ({
  type: ActionTypes.CARD_LINK_DELETE__SUCCESS,
  payload: {
    cardLink,
  },
});

deleteCardLink.failure = (cardLink, error) => ({
  type: ActionTypes.CARD_LINK_DELETE__FAILURE,
  payload: {
    cardLink,
    error,
  },
});

const handleCardLinkDelete = (cardLink) => ({
  type: ActionTypes.CARD_LINK_DELETE_HANDLE,
  payload: {
    cardLink,
  },
});

export default {
  loadCardLinks,
  createCardLink,
  handleCardLinkCreate,
  deleteCardLink,
  handleCardLinkDelete,
};
