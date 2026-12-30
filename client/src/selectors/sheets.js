/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { selectPath } from './router';
import { selectCurrentUserId } from './users';
import { isLocalId } from '../utils/local-id';
import { sortTabs } from '../utils/tabs';
import { comparePages } from '../utils/page-tree';
import { groupRootPagesByBoard } from '../utils/pages-home';
import { EMPTY_PERMISSIONS } from '../utils/object-permissions';
import { UserRoles } from '../constants/Enums';

export const selectIsSheetsFetching = ({ core: { isSheetsFetching } }) => isSheetsFetching;

export const selectIsSheetsFetched = ({ core: { isSheetsFetched } }) => isSheetsFetched;

const buildSheet = (sheetModel) => ({
  ...sheetModel.ref,
  isPersisted: !isLocalId(sheetModel.id),
});

export const makeSelectSheetById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Sheet }, id) => {
      const sheetModel = Sheet.withId(id);

      if (!sheetModel) {
        return sheetModel;
      }

      return buildSheet(sheetModel);
    },
  );

export const selectSheetById = makeSelectSheetById();

export const selectCurrentSheet = createSelector(
  orm,
  (state) => selectPath(state).sheetId,
  ({ Sheet }, id) => {
    if (!id) {
      return id;
    }

    const sheetModel = Sheet.withId(id);

    if (!sheetModel) {
      return sheetModel;
    }

    return buildSheet(sheetModel);
  },
);

// Sheets can be created by admins, project managers and members of a board of the project.
const canUserCreateSheet = (userModel, projectModel) => {
  if (userModel.role === UserRoles.ADMIN || projectModel.hasManagerWithUserId(userModel.id)) {
    return true;
  }

  return projectModel.hasMembershipWithUserIdInAnyBoard(userModel.id);
};

export const selectCanCurrentUserCreateSheet = createSelector(
  orm,
  (_, projectId) => projectId,
  (state) => selectCurrentUserId(state),
  ({ User, Project }, projectId, currentUserId) => {
    const userModel = User.withId(currentUserId);
    const projectModel = Project.withId(projectId);

    if (!userModel || !projectModel) {
      return false;
    }

    return canUserCreateSheet(userModel, projectModel);
  },
);

export const selectSheetsHomeGroupsForCurrentUser = createSelector(
  orm,
  (state) => selectCurrentUserId(state),
  ({ User, Project, Sheet, Board }, currentUserId) => {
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

    const sheetsByProjectId = {};

    Sheet.all()
      .toRefArray()
      .filter((sheet) => !sheet.isTab)
      .forEach((sheet) => {
        if (!sheetsByProjectId[sheet.projectId]) {
          sheetsByProjectId[sheet.projectId] = [];
        }

        sheetsByProjectId[sheet.projectId].push(sheet);
      });

    const projectIds = new Set(Object.keys(sheetsByProjectId));

    userModel.getProjectsModelArray().forEach((projectModel) => {
      if (canUserCreateSheet(userModel, projectModel)) {
        projectIds.add(projectModel.id);
      }
    });

    return [...projectIds]
      .map((projectId) => {
        const projectModel = Project.withId(projectId);
        const sheets = (sheetsByProjectId[projectId] || []).sort(comparePages);

        const boards = (boardsByProjectId[projectId] || []).sort(
          (a, b) => a.position - b.position || comparePages(a, b),
        );

        const { boards: boardGroups, generalPageIds } = groupRootPagesByBoard(sheets, boards);

        return {
          projectId,
          boards,
          boardGroups: boardGroups.map((boardGroup) => ({
            id: boardGroup.id,
            name: boardGroup.name,
            sheetIds: boardGroup.pageIds,
          })),
          generalSheetIds: generalPageIds,
          projectName: projectModel ? projectModel.name : null,
          canAdd: !!projectModel && canUserCreateSheet(userModel, projectModel),
          // Sheets that can be used as a template of a new sheet
          templates: sheets.map((sheet) => ({
            id: sheet.id,
            name: sheet.name,
            boardId: sheet.boardId || null,
          })),
          sheetsTotal: sheets.length,
        };
      })
      .sort((a, b) => (a.projectName || '').localeCompare(b.projectName || ''));
  },
);

// The board a sheet is filed under and who is on it, for the "board members can edit" setting:
// { boardName, isOn, members: [{ id, name }] }, or null for tabs and sheets without a board
export const makeSelectBoardAccessBySheetId = () =>
  createSelector(
    orm,
    (_, sheetId) => sheetId,
    ({ Sheet, Board, User }, sheetId) => {
      const sheetModel = Sheet.withId(sheetId);

      if (!sheetModel || sheetModel.parentId || !sheetModel.boardId) {
        return null;
      }

      const boardModel = Board.withId(sheetModel.boardId);

      if (!boardModel) {
        return null;
      }

      return {
        boardName: boardModel.name,
        isOn: !!sheetModel.boardMembersCanWrite,
        members: (boardModel.pageMemberUserIds || [])
          .map((userId) => User.withId(userId))
          .filter(Boolean)
          .map((userModel) => ({ id: userModel.id, name: userModel.name })),
      };
    },
  );

// { canRead, canWrite, canDelete, canManage, isOwner } of the current user on the sheet
export const makeSelectCurrentUserPermissionsForSheet = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    (state) => state.core.boardMembersCanReadPages,
    ({ User, Sheet }, id, currentUserId, boardMembersCanRead) => {
      const sheetModel = Sheet.withId(id);
      const userModel = User.withId(currentUserId);

      if (!sheetModel || !userModel) {
        return EMPTY_PERMISSIONS;
      }

      return sheetModel.getPermissionsForUser(userModel, boardMembersCanRead);
    },
  );

export const selectCurrentUserPermissionsForSheet = makeSelectCurrentUserPermissionsForSheet();

// Whether the current user is an instance admin or a manager of the sheet's project
export const makeSelectIsCurrentUserManagerForSheet = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    ({ User, Sheet }, id, currentUserId) => {
      const sheetModel = Sheet.withId(id);
      const userModel = User.withId(currentUserId);

      if (!sheetModel || !userModel) {
        return false;
      }

      return sheetModel.isManagerForUser(userModel);
    },
  );

// Whether the current user has a grant on the sheet (so can leave it)
export const makeSelectIsSheetGrantedToCurrentUser = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    ({ Sheet }, id, currentUserId) => {
      const sheetModel = Sheet.withId(id);

      return !!sheetModel && !!sheetModel.getPermissionModelForUser(currentUserId);
    },
  );

export const makeSelectPermissionsForSheet = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Sheet }, id) => {
      const sheetModel = Sheet.withId(id);

      if (!sheetModel) {
        return [];
      }

      return sheetModel
        .getPermissionsQuerySet()
        .toModelArray()
        .filter((sheetPermissionModel) => !!sheetPermissionModel.user)
        .map((sheetPermissionModel) => ({
          ...sheetPermissionModel.ref,
          isPersisted: !isLocalId(sheetPermissionModel.id),
          isInherited: false,
          user: sheetPermissionModel.user.ref,
          sheet: {
            id: sheetModel.id,
            name: sheetModel.name,
          },
        }));
    },
  );

// Project, board and owner names of a sheet
export const makeSelectSheetChromeById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Sheet, Board, Project, User }, id) => {
      const sheetModel = Sheet.withId(id);

      if (!sheetModel) {
        return null;
      }

      const projectModel = Project.withId(sheetModel.projectId);
      const boardModel = sheetModel.boardId ? Board.withId(sheetModel.boardId) : null;
      const ownerModel = sheetModel.ownerUserId ? User.withId(sheetModel.ownerUserId) : null;

      return {
        projectId: sheetModel.projectId,
        projectName: projectModel ? projectModel.name : null,
        boardId: boardModel ? boardModel.id : null,
        boardName: boardModel ? boardModel.name : null,
        ownerName: ownerModel ? ownerModel.name : null,
      };
    },
  );

// The tabs of the sheet (or of the sheet it is a tab of): the sheet itself first, then its tab
// sheets by position. { ownerId, tabs: [{ id, name, isOwner, isPersisted }] }, `name` of the owner
// is its tab name (null for the default label).
export const makeSelectTabsBySheetId = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Sheet }, id) => {
      const sheetModel = Sheet.withId(id);

      if (!sheetModel) {
        return null;
      }

      const ownerModel = sheetModel.isTab ? Sheet.withId(sheetModel.parentId) : sheetModel;

      if (!ownerModel) {
        return null;
      }

      return {
        ownerId: ownerModel.id,
        tabs: sortTabs([
          {
            id: ownerModel.id,
            name: ownerModel.tabName || null,
            position: ownerModel.tabPosition || 0,
            isOwner: true,
            isPersisted: !isLocalId(ownerModel.id),
          },
          ...Sheet.all()
            .toRefArray()
            .filter((sheet) => sheet.isTab && sheet.parentId === ownerModel.id)
            .sort(comparePages)
            .map((sheet) => ({
              id: sheet.id,
              name: sheet.name,
              position: sheet.position,
              isOwner: false,
              isPersisted: !isLocalId(sheet.id),
            })),
        ]),
      };
    },
  );

export const selectTabsBySheetId = makeSelectTabsBySheetId();

// New sheets go to the end of the project's sheets
export const selectNextSheetPosition = createSelector(
  orm,
  (_, projectId) => projectId,
  ({ Sheet }, projectId) => {
    const positions = Sheet.filter({ projectId })
      .toRefArray()
      .filter((sheet) => !sheet.isTab)
      .map((sheet) => sheet.position)
      .filter((position) => Number.isFinite(position));

    return (positions.length > 0 ? Math.max(...positions) : 0) + 65536;
  },
);

// Users that can be picked in a person cell: known users (store) as [{ id, name }]
export const selectKnownUsersForSheets = createSelector(orm, ({ User }) =>
  User.all()
    .toRefArray()
    .map((user) => ({
      id: user.id,
      name: user.name || user.username || user.email || user.id,
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
);

export default {
  makeSelectBoardAccessBySheetId,
  selectIsSheetsFetching,
  selectIsSheetsFetched,
  makeSelectSheetById,
  selectSheetById,
  selectCurrentSheet,
  selectSheetsHomeGroupsForCurrentUser,
  selectCanCurrentUserCreateSheet,
  makeSelectCurrentUserPermissionsForSheet,
  selectCurrentUserPermissionsForSheet,
  makeSelectIsCurrentUserManagerForSheet,
  makeSelectIsSheetGrantedToCurrentUser,
  makeSelectPermissionsForSheet,
  makeSelectSheetChromeById,
  makeSelectTabsBySheetId,
  selectTabsBySheetId,
  selectNextSheetPosition,
  selectKnownUsersForSheets,
};
