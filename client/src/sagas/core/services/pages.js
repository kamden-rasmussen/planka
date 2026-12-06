/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import pick from 'lodash/pick';
import { call, put, select, take } from 'redux-saga/effects';

import { goToPage, goToPages } from './router';
import request from '../request';
import selectors from '../../../selectors';
import actions from '../../../actions';
import api from '../../../api';
import { createLocalId } from '../../../utils/local-id';
import ActionTypes from '../../../constants/ActionTypes';
import ErrorCodes from '../../../constants/ErrorCodes';

export function* fetchPages() {
  yield put(actions.fetchPages());

  let pages;
  let pageMemberships;
  let projects;
  let projectManagers;
  let users;

  try {
    ({
      items: pages,
      included: { pageMemberships, projects, projectManagers, users },
    } = yield call(request, api.getPages));
  } catch (error) {
    yield put(actions.fetchPages.failure(error));
    return;
  }

  yield put(actions.fetchPages.success(pages, pageMemberships, projects, projectManagers, users));
}

// A socket GET of a page also joins its room (page:<rootId>) on the server.
export function* fetchPage(id) {
  yield put(actions.fetchPage(id));

  let page;
  let pageMemberships;
  let users;

  try {
    ({
      item: page,
      included: { pageMemberships, users },
    } = yield call(request, api.getPage, id));
  } catch (error) {
    yield put(actions.fetchPage.failure(id, error, error.code === ErrorCodes.NOT_FOUND));
    return;
  }

  yield put(actions.fetchPage.success(page, pageMemberships, users));
}

export function* fetchPagesForCurrentLocation(isReconnect = false) {
  const isPagesFetched = yield select(selectors.selectIsPagesFetched);

  if (isReconnect) {
    if (isPagesFetched) {
      yield call(fetchPages);
    }
  }

  const isPagesAppActive = yield select(selectors.selectIsPagesAppActive);

  if (!isPagesAppActive) {
    return;
  }

  if (!isReconnect) {
    const isPagesFetching = yield select(selectors.selectIsPagesFetching);

    if (isPagesFetching) {
      yield take([ActionTypes.PAGES_FETCH__SUCCESS, ActionTypes.PAGES_FETCH__FAILURE]);
    } else if (!isPagesFetched) {
      yield call(fetchPages);
    }
  }

  const { pageId } = yield select(selectors.selectPath);

  if (pageId) {
    const page = yield select(selectors.selectPageById, pageId);

    if (page.isPersisted && (isReconnect || page.isFetching === null)) {
      yield call(fetchPage, pageId);
    }
  }
}

export function* createPage(projectId, data) {
  const localId = yield call(createLocalId);
  const parentId = data.parentId || null;

  const nextData = {
    ...data,
    position: yield select(selectors.selectNextPagePosition, projectId, parentId),
  };

  if (!parentId) {
    delete nextData.parentId;
  }

  yield put(
    actions.createPage({
      content: null,
      ...nextData,
      projectId,
      parentId,
      id: localId,
    }),
  );

  let page;
  let pageMemberships;

  try {
    ({ item: page, included: { pageMemberships } = {} } = yield call(
      request,
      api.createPage,
      projectId,
      nextData,
    ));
  } catch (error) {
    yield put(actions.createPage.failure(localId, error));
    return;
  }

  yield put(actions.createPage.success(localId, page, pageMemberships));
  yield call(goToPage, page.id);
}

export function* handlePageCreate(page) {
  yield put(actions.handlePageCreate(page));
}

export function* updatePage(id, data) {
  const prevPage = yield select(selectors.selectPageById, id);
  const prevData = prevPage ? pick(prevPage, Object.keys(data)) : undefined;

  yield put(actions.updatePage(id, data));

  let page;
  try {
    ({ item: page } = yield call(request, api.updatePage, id, data));
  } catch (error) {
    yield put(actions.updatePage.failure(id, error, prevData));
    return;
  }

  yield put(actions.updatePage.success(page));
}

export function* handlePageUpdate(page) {
  yield put(actions.handlePageUpdate(page));
}

export function* movePage(id, parentId, index) {
  const { projectId } = yield select(selectors.selectPageById, id);

  const position = yield select(selectors.selectNextPagePosition, projectId, parentId, index, id);

  yield call(updatePage, id, {
    parentId,
    position,
  });
}

export function* duplicatePage(id) {
  yield put(actions.duplicatePage(id));

  let page;
  let pages;
  let pageMemberships;

  try {
    ({ item: page, included: { pages, pageMemberships } = {} } = yield call(
      request,
      api.duplicatePage,
      id,
      {},
    ));
  } catch (error) {
    yield put(actions.duplicatePage.failure(id, error));
    return;
  }

  yield put(actions.duplicatePage.success(page, pages, pageMemberships));
}

function* leavePageIfInside(id) {
  const isCurrentPageWithin = yield select(selectors.selectIsCurrentPageWithinPage, id);

  if (!isCurrentPageWithin) {
    return;
  }

  const page = yield select(selectors.selectPageById, id);

  if (page && page.parentId) {
    const parentPage = yield select(selectors.selectPageById, page.parentId);

    if (parentPage) {
      yield call(goToPage, parentPage.id);
      return;
    }
  }

  yield call(goToPages);
}

export function* deletePage(id) {
  yield call(leavePageIfInside, id);
  yield put(actions.deletePage(id));

  let page;
  try {
    ({ item: page } = yield call(request, api.deletePage, id));
  } catch (error) {
    yield put(actions.deletePage.failure(id, error));
    return;
  }

  yield put(actions.deletePage.success(page));
}

export function* handlePageDelete(page) {
  yield call(leavePageIfInside, page.id);
  yield put(actions.handlePageDelete(page));
}

export default {
  fetchPages,
  fetchPage,
  fetchPagesForCurrentLocation,
  createPage,
  handlePageCreate,
  updatePage,
  handlePageUpdate,
  movePage,
  duplicatePage,
  deletePage,
  handlePageDelete,
};
