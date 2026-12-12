/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { call, put, select } from 'redux-saga/effects';

import request from '../request';
import selectors from '../../../selectors';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';

export function* createCardLink(cardId, data, target) {
  const localId = yield call(createLocalId);

  yield put(
    actions.createCardLink({
      pageId: null,
      sheetId: null,
      ...data,
      cardId,
      target,
      id: localId,
    }),
  );

  let cardLink;
  try {
    ({ item: cardLink } = yield call(request, api.createCardLink, cardId, data));
  } catch (error) {
    yield put(actions.createCardLink.failure(localId, error));
    return;
  }

  yield put(actions.createCardLink.success(localId, cardLink));
}

export function* handleCardLinkCreate(cardLink) {
  yield put(actions.handleCardLinkCreate(cardLink));
}

export function* deleteCardLink(id) {
  const cardLink = yield select(selectors.selectCardLinkById, id);

  if (!cardLink) {
    return;
  }

  yield put(actions.deleteCardLink(id));

  try {
    yield call(request, api.deleteCardLink, id);
  } catch (error) {
    yield put(actions.deleteCardLink.failure(cardLink, error));
    return;
  }

  yield put(actions.deleteCardLink.success(cardLink));
}

export function* handleCardLinkDelete(cardLink) {
  yield put(actions.handleCardLinkDelete(cardLink));
}

export default {
  createCardLink,
  handleCardLinkCreate,
  deleteCardLink,
  handleCardLinkDelete,
};
