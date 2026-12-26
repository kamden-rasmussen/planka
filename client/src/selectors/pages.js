/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { selectPath } from './router';
import { selectCurrentUserId } from './users';
import { isLocalId } from '../utils/local-id';
import { comparePages } from '../utils/page-tree';
import { groupRootPagesByBoard } from '../utils/pages-home';
import { EMPTY_PAGE_PERMISSIONS } from '../utils/page-permissions';
import { UserRoles } from '../constants/Enums';

export const selectIsPagesFetching = ({ core: { isPagesFetching } }) => isPagesFetching;

export const selectIsPagesFetched = ({ core: { isPagesFetched } }) => isPagesFetched;

const buildPage = (pageModel) => ({
  ...pageModel.ref,
  isPersisted: !isLocalId(pageModel.id),
});

export const makeSelectPageById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Page }, id) => {
      const pageModel = Page.withId(id);

      if (!pageModel) {
        return pageModel;
      }

      return buildPage(pageModel);
    },
  );

export const selectPageById = makeSelectPageById();

export const selectCurrentPage = createSelector(
  orm,
  (state) => selectPath(state).pageId,
  ({ Page }, id) => {
    if (!id) {
      return id;
    }

    const pageModel = Page.withId(id);

    if (!pageModel) {
      return pageModel;
    }

    return buildPage(pageModel);
  },
);

// Lightweight records for tree building: only what the tree needs.
export const makeSelectPagesForTreeByProjectId = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    ({ Page }, projectId) =>
      Page.filter({
        projectId,
      })
        .toRefArray()
        .filter((page) => !page.isTab)
        .map((page) => ({
          id: page.id,
          parentId: page.parentId,
          position: page.position,
          name: page.name,
          isPersisted: !isLocalId(page.id),
        })),
  );

export const selectPagesForTreeByProjectId = makeSelectPagesForTreeByProjectId();

// Root pages can be created by admins, project managers and members of a board of the project.
const canUserCreateRootPage = (userModel, projectModel) => {
  if (userModel.role === UserRoles.ADMIN || projectModel.hasManagerWithUserId(userModel.id)) {
    return true;
  }

  return projectModel.hasMembershipWithUserIdInAnyBoard(userModel.id);
};

/*
 * Projects shown on the pages home: every project with a readable page,
 * plus every project where the current user may create a root page.
 */
export const selectPagesHomeGroupsForCurrentUser = createSelector(
  orm,
  (state) => selectCurrentUserId(state),
  ({ User, Project, Page, Board }, currentUserId) => {
    const userModel = User.withId(currentUserId);

    if (!userModel) {
      return [];
    }

    const boardsByProjectId = {};

    Board.all()
      .toRefArray()
      .forEach((board) => {
        if (!boardsByProjectId[board.projectId]) {
          boardsByProjectId[board.projectId] = [];
        }

        boardsByProjectId[board.projectId].push({
          id: board.id,
          name: board.name,
          position: board.position,
          memberUserIds: board.pageMemberUserIds || [],
        });
      });

    const pagesByProjectId = {};

    Page.all()
      .toRefArray()
      .filter((page) => !page.isTab)
      .forEach((page) => {
        if (!pagesByProjectId[page.projectId]) {
          pagesByProjectId[page.projectId] = [];
        }

        pagesByProjectId[page.projectId].push(page);
      });

    const projectIds = new Set(Object.keys(pagesByProjectId));

    userModel.getProjectsModelArray().forEach((projectModel) => {
      if (canUserCreateRootPage(userModel, projectModel)) {
        projectIds.add(projectModel.id);
      }
    });

    return [...projectIds]
      .map((projectId) => {
        const projectModel = Project.withId(projectId);
        const pages = pagesByProjectId[projectId] || [];
        const pageIds = new Set(pages.map((page) => page.id));

        const rootPages = pages
          .filter((page) => !page.parentId || !pageIds.has(page.parentId))
          .sort(comparePages);

        const boards = (boardsByProjectId[projectId] || []).sort(
          (a, b) => a.position - b.position || comparePages(a, b),
        );

        const { boards: boardGroups, generalPageIds } = groupRootPagesByBoard(rootPages, boards);

        return {
          projectId,
          boards,
          boardGroups,
          generalPageIds,
          projectName: projectModel ? projectModel.name : null,
          canAdd: !!projectModel && canUserCreateRootPage(userModel, projectModel),
          rootPageIds: rootPages.map((page) => page.id),
          // Root pages that can be copied into a new page
          templates: rootPages.map((page) => ({
            id: page.id,
            name: page.name,
            boardId: page.boardId || null,
          })),
          pagesTotal: pages.length,
        };
      })
      .sort((a, b) => (a.projectName || '').localeCompare(b.projectName || ''));
  },
);

// The boards of a project a root page can be filed under: [{ id, name }]
export const makeSelectBoardsForProjectId = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    ({ Board }, projectId) =>
      Board.filter({
        projectId,
      })
        .toRefArray()
        .sort((a, b) => a.position - b.position || comparePages(a, b))
        .map((board) => ({
          id: board.id,
          name: board.name,
        })),
  );

export const selectBoardsForProjectId = makeSelectBoardsForProjectId();

// The board a root page is filed under and who is on it, for the "board members can edit" setting:
// { boardName, isOn, members: [{ id, name }] }, or null for sub-pages and pages without a board
export const makeSelectBoardAccessByPageId = () =>
  createSelector(
    orm,
    (_, pageId) => pageId,
    ({ Page, Board, User }, pageId) => {
      const pageModel = Page.withId(pageId);

      if (!pageModel || pageModel.parentId || !pageModel.boardId) {
        return null;
      }

      const boardModel = Board.withId(pageModel.boardId);

      if (!boardModel) {
        return null;
      }

      return {
        boardName: boardModel.name,
        isOn: !!pageModel.boardMembersCanWrite,
        members: (boardModel.pageMemberUserIds || [])
          .map((userId) => User.withId(userId))
          .filter(Boolean)
          .map((userModel) => ({ id: userModel.id, name: userModel.name })),
      };
    },
  );

export const selectBoardAccessByPageId = makeSelectBoardAccessByPageId();

// { canRead, canWrite, canDelete, canManage, isOwner } of the current user on the page
export const makeSelectCurrentUserPermissionsForPage = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    (state) => state.core.boardMembersCanReadPages,
    ({ User, Page }, id, currentUserId, boardMembersCanReadPages) => {
      const pageModel = Page.withId(id);
      const userModel = User.withId(currentUserId);

      if (!pageModel || !userModel) {
        return EMPTY_PAGE_PERMISSIONS;
      }

      return pageModel.getPermissionsForUser(userModel, boardMembersCanReadPages);
    },
  );

export const selectCurrentUserPermissionsForPage = makeSelectCurrentUserPermissionsForPage();

// Whether the current user is an instance admin or a manager of the page's project
export const makeSelectIsCurrentUserManagerForPage = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    ({ User, Page }, id, currentUserId) => {
      const pageModel = Page.withId(id);
      const userModel = User.withId(currentUserId);

      if (!pageModel || !userModel) {
        return false;
      }

      return pageModel.isManagerForUser(userModel);
    },
  );

export const selectIsCurrentUserManagerForPage = makeSelectIsCurrentUserManagerForPage();

export const selectCanCurrentUserCreateRootPage = createSelector(
  orm,
  (_, projectId) => projectId,
  (state) => selectCurrentUserId(state),
  ({ User, Project }, projectId, currentUserId) => {
    const userModel = User.withId(currentUserId);
    const projectModel = Project.withId(projectId);

    if (!userModel || !projectModel) {
      return false;
    }

    return canUserCreateRootPage(userModel, projectModel);
  },
);

// By page id, the permissions of the current user on the pages of the project.
export const makeSelectCurrentUserPermissionsByPageIdForProject = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    (state) => selectCurrentUserId(state),
    (state) => state.core.boardMembersCanReadPages,
    ({ User, Page }, projectId, currentUserId, boardMembersCanReadPages) => {
      const userModel = User.withId(currentUserId);

      if (!userModel) {
        return {};
      }

      return Object.fromEntries(
        Page.filter({
          projectId,
        })
          .toModelArray()
          .map((pageModel) => [
            pageModel.id,
            pageModel.getPermissionsForUser(userModel, boardMembersCanReadPages),
          ]),
      );
    },
  );

export const selectCurrentUserPermissionsByPageIdForProject =
  makeSelectCurrentUserPermissionsByPageIdForProject();

// Ids of the project's pages the current user has a grant on (so can leave)
export const makeSelectCurrentUserGrantedPageIdsByProjectId = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    (state) => selectCurrentUserId(state),
    ({ User }, projectId, currentUserId) => {
      const userModel = User.withId(currentUserId);

      if (!userModel) {
        return [];
      }

      return userModel.pagePermissions
        .toModelArray()
        .filter(
          (pagePermissionModel) =>
            !!pagePermissionModel.page && pagePermissionModel.page.projectId === projectId,
        )
        .map((pagePermissionModel) => pagePermissionModel.pageId);
    },
  );

// The grants on the page itself, and the ones inherited from its (readable) ancestors
export const makeSelectPermissionsForPage = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Page }, id) => {
      const pageModel = Page.withId(id);

      if (!pageModel) {
        return [];
      }

      return pageModel.getPathModelArray().flatMap((pathPageModel) =>
        pathPageModel
          .getPermissionsQuerySet()
          .toModelArray()
          .filter((pagePermissionModel) => !!pagePermissionModel.user)
          .map((pagePermissionModel) => ({
            ...pagePermissionModel.ref,
            isPersisted: !isLocalId(pagePermissionModel.id),
            isInherited: pathPageModel.id !== id,
            user: pagePermissionModel.user.ref,
            page: {
              id: pathPageModel.id,
              name: pathPageModel.name,
            },
          })),
      );
    },
  );

export const selectPermissionsForPage = makeSelectPermissionsForPage();

export const selectRootPageIdForPage = createSelector(
  orm,
  (_, id) => id,
  ({ Page }, id) => {
    const pageModel = Page.withId(id);

    if (!pageModel) {
      return null;
    }

    return pageModel.getRootModel().id;
  },
);

// Whether the page open in the current route is the page with the given id or one of its descendants.
export const selectIsCurrentPageWithinPage = createSelector(
  orm,
  (_, id) => id,
  (state) => selectPath(state).pageId,
  ({ Page }, id, currentPageId) => {
    if (!currentPageId) {
      return false;
    }

    if (currentPageId === id) {
      return true;
    }

    const pageModel = Page.withId(currentPageId);
    return !!pageModel && pageModel.isDescendantOf(id);
  },
);

// The tabs of the page (or of the page it is a tab of): the page itself first, then its tab pages
// by position. { ownerId, tabs: [{ id, name, isOwner, isPersisted }] }, `name` of the owner is its
// tab name (null for the default label).
export const makeSelectTabsByPageId = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Page }, id) => {
      const pageModel = Page.withId(id);

      if (!pageModel) {
        return null;
      }

      const ownerModel = pageModel.isTab ? Page.withId(pageModel.parentId) : pageModel;

      if (!ownerModel) {
        return null;
      }

      return {
        ownerId: ownerModel.id,
        tabs: [
          {
            id: ownerModel.id,
            name: ownerModel.tabName || null,
            position: 0,
            isOwner: true,
            isPersisted: !isLocalId(ownerModel.id),
          },
          ...ownerModel
            .getChildrenQuerySet()
            .toRefArray()
            .filter((page) => page.isTab)
            .map((page) => ({
              id: page.id,
              name: page.name,
              position: page.position,
              isOwner: false,
              isPersisted: !isLocalId(page.id),
            })),
        ],
      };
    },
  );

export const selectTabsByPageId = makeSelectTabsByPageId();

export default {
  makeSelectBoardAccessByPageId,
  selectBoardAccessByPageId,
  selectIsPagesFetching,
  selectIsPagesFetched,
  makeSelectPageById,
  selectPageById,
  selectCurrentPage,
  makeSelectPagesForTreeByProjectId,
  selectPagesForTreeByProjectId,
  selectPagesHomeGroupsForCurrentUser,
  makeSelectBoardsForProjectId,
  selectBoardsForProjectId,
  makeSelectCurrentUserPermissionsForPage,
  selectCurrentUserPermissionsForPage,
  makeSelectIsCurrentUserManagerForPage,
  selectIsCurrentUserManagerForPage,
  selectCanCurrentUserCreateRootPage,
  makeSelectCurrentUserPermissionsByPageIdForProject,
  selectCurrentUserPermissionsByPageIdForProject,
  makeSelectCurrentUserGrantedPageIdsByProjectId,
  makeSelectPermissionsForPage,
  selectPermissionsForPage,
  selectRootPageIdForPage,
  selectIsCurrentPageWithinPage,
  makeSelectTabsByPageId,
  selectTabsByPageId,
};
