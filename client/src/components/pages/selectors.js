/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../../orm';

/*
 * View-model selectors of the page view chrome (breadcrumb, meta line, sidebar groups).
 * `boardId` is read defensively: only root pages carry it, and it may be absent (the board of a
 * sub-page is the one of its root page).
 */

const getBoardName = (Board, boardId) => {
  if (!boardId) {
    return null;
  }

  const boardModel = Board.withId(boardId);
  return boardModel ? boardModel.name : null;
};

// Project, board, ancestors, owner and last editor of a page
export const makeSelectPageChromeById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Page, Board, Project, User }, id) => {
      const pageModel = Page.withId(id);

      if (!pageModel) {
        return null;
      }

      const path = pageModel.getPathModelArray().reverse();
      const rootModel = path[0];

      const projectModel = Project.withId(pageModel.projectId);
      const ownerModel = pageModel.ownerUserId ? User.withId(pageModel.ownerUserId) : null;
      const editorModel = pageModel.updatedById ? User.withId(pageModel.updatedById) : null;

      const boardName = getBoardName(Board, rootModel.ref.boardId);

      return {
        projectId: pageModel.projectId,
        projectName: projectModel ? projectModel.name : null,
        // Null for "General" (no board, or one that is not known)
        boardId: boardName ? rootModel.ref.boardId : null,
        boardName,
        ancestors: path.slice(0, -1).map((model) => ({
          id: model.id,
          name: model.name,
        })),
        ownerName: ownerModel ? ownerModel.name : null,
        editorName: editorModel ? editorModel.name : null,
      };
    },
  );

// { [pageId]: boardId } of the root pages of a project that have a board
export const makeSelectBoardIdByRootPageId = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    ({ Page }, projectId) => {
      const result = {};

      Page.filter({
        projectId,
      })
        .toRefArray()
        .forEach((page) => {
          if (page.boardId && !page.parentId) {
            result[page.id] = page.boardId;
          }
        });

      return result;
    },
  );

// { [boardId]: name } of the known boards of a project
export const makeSelectBoardNameById = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    ({ Board }, projectId) => {
      const result = {};

      Board.filter({
        projectId,
      })
        .toRefArray()
        .forEach((board) => {
          result[board.id] = board.name;
        });

      return result;
    },
  );
