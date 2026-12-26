/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import pick from 'lodash/pick';
import { call, put, select, take } from 'redux-saga/effects';

import { goToPage, goToPages } from './router';
import { createCardLink } from './card-links';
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
  let pagePermissions;
  let projects;
  let projectManagers;
  let boards;
  let users;
  let boardMembersCanReadPages;
  let boardMembers;

  try {
    ({
      items: pages,
      included: {
        pagePermissions,
        projects,
        projectManagers,
        boards,
        users,
        boardMembersCanReadPages,
        boardMembers,
      },
    } = yield call(request, api.getPages));
  } catch (error) {
    yield put(actions.fetchPages.failure(error));
    return;
  }

  yield put(
    actions.fetchPages.success(
      pages,
      pagePermissions,
      projects,
      projectManagers,
      users,
      boards.map((board) => ({
        ...board,
        pageMemberUserIds: (boardMembers && boardMembers[board.id]) || [],
      })),
      boardMembersCanReadPages,
    ),
  );
}

export function* fetchPage(id) {
  yield put(actions.fetchPage(id));

  let page;
  let pagePermissions;
  let users;

  try {
    ({
      item: page,
      included: { pagePermissions, users },
    } = yield call(request, api.getPage, id));
  } catch (error) {
    yield put(actions.fetchPage.failure(id, error, error.code === ErrorCodes.NOT_FOUND));
    return;
  }

  yield put(actions.fetchPage.success(page, pagePermissions, users));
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

// Copies an existing root page (and its sub-pages) of the project into a new page, then files
// the copy under the wanted board.
function* createPageFromTemplate(
  projectId,
  { templatePageId, boardId, boardMembersCanWrite, name },
) {
  yield put(actions.duplicatePage(templatePageId));

  let page;
  let pages;

  try {
    ({
      item: page,
      included: { pages },
    } = yield call(request, api.duplicatePage, templatePageId, { name }));
  } catch (error) {
    yield put(actions.duplicatePage.failure(templatePageId, error));
    return;
  }

  yield put(actions.duplicatePage.success(page, pages));

  // The copy has no board and nobody on it: board members edit it unless the creator said no
  const isBoardEditable = !!boardId && boardMembersCanWrite !== false;

  if (
    (boardId || null) !== (page.boardId || null) ||
    isBoardEditable !== !!page.boardMembersCanWrite
  ) {
    try {
      const { item: updatedPage } = yield call(request, api.updatePage, page.id, {
        boardId: boardId || null,
        boardMembersCanWrite: isBoardEditable,
      });

      yield put(actions.updatePage.success(updatedPage));
    } catch (error) {
      yield put(actions.updatePage.failure(page.id, error));
    }
  }

  yield call(goToPage, page.id);
}

export function* createPage(projectId, data) {
  if (data.templatePageId) {
    yield call(createPageFromTemplate, projectId, data);
    return;
  }

  const localId = yield call(createLocalId);
  const parentId = data.parentId || null;

  // A page created from a card is linked to it
  const { cardId, ...pageData } = data;

  const nextData = {
    ...pageData,
    position: yield select(selectors.selectNextPagePosition, projectId, parentId),
  };

  if (!parentId) {
    delete nextData.parentId;
  }

  const currentUserId = yield select(selectors.selectCurrentUserId);

  yield put(
    actions.createPage({
      content: null,
      ...nextData,
      projectId,
      parentId,
      id: localId,
      ownerUserId: currentUserId,
    }),
  );

  let page;
  try {
    ({ item: page } = yield call(request, api.createPage, projectId, nextData));
  } catch (error) {
    yield put(actions.createPage.failure(localId, error));
    return;
  }

  yield put(actions.createPage.success(localId, page));

  if (cardId) {
    yield call(createCardLink, cardId, { pageId: page.id }, { name: page.name, path: [] });
  }

  yield call(goToPage, page.id);
}

export function* handlePagesSettingUpdate(data) {
  yield put(actions.handlePagesSettingUpdate(data));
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

// Shared toggle state: applied locally right away. The response is not merged back, a later toggle
// may already be in flight (requests go in order over the socket, the last one wins on the server).
export function* updatePageOpenCuts(id, openCuts) {
  const prevPage = yield select(selectors.selectPageById, id);
  const prevData = prevPage ? { openCuts: prevPage.openCuts } : undefined;

  yield put(actions.updatePage(id, { openCuts }));

  try {
    yield call(request, api.updatePageOpenCuts, id, openCuts);
  } catch (error) {
    yield put(actions.updatePage.failure(id, error, prevData));
  }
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

  try {
    ({
      item: page,
      included: { pages },
    } = yield call(request, api.duplicatePage, id, {}));
  } catch (error) {
    yield put(actions.duplicatePage.failure(id, error));
    return;
  }

  yield put(actions.duplicatePage.success(page, pages));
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
  handlePagesSettingUpdate,
  handlePageCreate,
  updatePage,
  updatePageOpenCuts,
  handlePageUpdate,
  movePage,
  duplicatePage,
  deletePage,
  handlePageDelete,
};
