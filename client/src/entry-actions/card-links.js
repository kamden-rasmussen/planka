/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import EntryActionTypes from '../constants/EntryActionTypes';

// `target` is the summary shown until the server answers ({ name, path })
const createCardLink = (cardId, data, target) => ({
  type: EntryActionTypes.CARD_LINK_CREATE,
  payload: {
    cardId,
    data,
    target,
  },
});

const handleCardLinkCreate = (cardLink) => ({
  type: EntryActionTypes.CARD_LINK_CREATE_HANDLE,
  payload: {
    cardLink,
  },
});

const deleteCardLink = (id) => ({
  type: EntryActionTypes.CARD_LINK_DELETE,
  payload: {
    id,
  },
});

const handleCardLinkDelete = (cardLink) => ({
  type: EntryActionTypes.CARD_LINK_DELETE_HANDLE,
  payload: {
    cardLink,
  },
});

export default {
  createCardLink,
  handleCardLinkCreate,
  deleteCardLink,
  handleCardLinkDelete,
};
