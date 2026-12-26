/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import { isLocalId } from '../utils/local-id';
import ActionTypes from '../constants/ActionTypes';
import { UserRoles } from '../constants/Enums';
import { computeObjectPermissions } from '../utils/object-permissions';

export default class extends BaseModel {
  static modelName = 'Sheet';

  static fields = {
    id: attr(),
    position: attr(),
    name: attr(),
    data: attr(),
    parentId: attr(), // the sheet this sheet is a tab of
    isTab: attr(),
    tabName: attr(), // label of the sheet's own (first) tab, null for the default
    boardId: attr(),
    boardMembersCanWrite: attr(), // everyone on its board can edit it (and its tabs)
    ownerUserId: attr(),
    createdById: attr(),
    updatedById: attr(),
    createdAt: attr({
      getDefault: () => new Date(),
    }),
    updatedAt: attr(),
    isFetching: attr({
      getDefault: () => null,
    }),
    projectId: fk({
      to: 'Project',
      as: 'project',
      relatedName: 'sheets',
    }),
  };

  static reducer({ type, payload }, Sheet) {
    switch (type) {
      case ActionTypes.SHEETS_FETCH__SUCCESS: {
        const sheetIds = new Set(payload.sheets.map((sheet) => sheet.id));

        // Drop persisted sheets that are no longer accessible (e.g. after a reconnect).
        Sheet.all()
          .toModelArray()
          .forEach((sheetModel) => {
            if (!sheetIds.has(sheetModel.id) && !isLocalId(sheetModel.id)) {
              sheetModel.deleteWithRelated();
            }
          });

        payload.sheets.forEach((sheet) => {
          Sheet.upsert(sheet);
        });

        break;
      }
      case ActionTypes.SHEET_FETCH: {
        const sheetModel = Sheet.withId(payload.id);

        if (sheetModel) {
          sheetModel.update({
            isFetching: true,
          });
        }

        break;
      }
      case ActionTypes.SHEET_FETCH__SUCCESS:
        Sheet.upsert({
          ...payload.sheet,
          data: payload.data === undefined ? payload.sheet.data : payload.data,
          isFetching: false,
        });

        break;
      case ActionTypes.SHEET_FETCH__FAILURE: {
        const sheetModel = Sheet.withId(payload.id);

        if (sheetModel) {
          if (payload.isNotFound) {
            sheetModel.deleteWithRelated();
          } else {
            sheetModel.update({
              isFetching: false,
            });
          }
        }

        break;
      }
      case ActionTypes.SHEET_CREATE:
      case ActionTypes.SHEET_CREATE_HANDLE:
        Sheet.upsert(payload.sheet);

        break;
      case ActionTypes.SHEET_UPDATE__SUCCESS:
      case ActionTypes.SHEET_UPDATE_HANDLE:
        // Repositioning broadcasts partial items ({ id, position }), upsert merges them.
        Sheet.upsert(payload.sheet);

        break;
      case ActionTypes.SHEET_CREATE__SUCCESS:
        Sheet.withId(payload.localId).delete();
        Sheet.upsert(payload.sheet);

        break;
      case ActionTypes.SHEET_CREATE__FAILURE:
        Sheet.withId(payload.localId).delete();

        break;
      case ActionTypes.SHEET_UPDATE: {
        const sheetModel = Sheet.withId(payload.id);

        if (sheetModel) {
          sheetModel.update(payload.data);
        }

        break;
      }
      case ActionTypes.SHEET_UPDATE__FAILURE: {
        const sheetModel = Sheet.withId(payload.id);

        if (sheetModel && payload.prevData) {
          sheetModel.update(payload.prevData);
        }

        break;
      }
      case ActionTypes.SHEET_DUPLICATE__SUCCESS:
        Sheet.upsert(payload.sheet);

        payload.sheets.forEach((sheet) => {
          Sheet.upsert(sheet);
        });

        break;
      case ActionTypes.SHEET_DELETE: {
        const sheetModel = Sheet.withId(payload.id);

        if (sheetModel) {
          sheetModel.deleteWithRelated();
        }

        break;
      }
      case ActionTypes.SHEET_DELETE__SUCCESS:
      case ActionTypes.SHEET_DELETE_HANDLE: {
        const sheetModel = Sheet.withId(payload.sheet.id);

        if (sheetModel) {
          sheetModel.deleteWithRelated();
        }

        break;
      }
      case ActionTypes.PROJECT_DELETE:
      case ActionTypes.PROJECT_DELETE__SUCCESS:
      case ActionTypes.PROJECT_DELETE_HANDLE: {
        const projectId = type === ActionTypes.PROJECT_DELETE ? payload.id : payload.project.id;

        Sheet.filter({
          projectId,
        })
          .toModelArray()
          .forEach((sheetModel) => {
            sheetModel.deleteWithRelated();
          });

        break;
      }
      default:
    }
  }

  getPermissionsQuerySet() {
    return this.permissions.orderBy(['id.length', 'id']);
  }

  getPermissionModelForUser(userId) {
    return this.permissions
      .filter({
        userId,
      })
      .first();
  }

  isManagerForUser(userModel) {
    if (userModel.role === UserRoles.ADMIN) {
      return true;
    }

    const projectModel = this.project;

    return !!projectModel && projectModel.hasManagerWithUserId(userModel.id);
  }

  // { canRead, canWrite, canDelete, canManage, isOwner }; `boardMembersCanRead` is the instance
  // setting shared with pages (board members can read what is filed under their board).
  getPermissionsForUser(userModel, boardMembersCanRead = false) {
    // A tab follows the sheet it belongs to
    const parentModel = this.parentId ? this.getClass().withId(this.parentId) : null;
    const pathModels = parentModel ? [this, parentModel] : [this];

    const grantByObjectId = {};

    pathModels.forEach((sheetModel) => {
      const permissionModel = sheetModel.getPermissionModelForUser(userModel.id);

      if (permissionModel) {
        grantByObjectId[sheetModel.id] = permissionModel.ref;
      }
    });

    const memberBoardIds = userModel.boardMemberships
      .toRefArray()
      .map((boardMembership) => boardMembership.boardId);

    return computeObjectPermissions({
      grantByObjectId,
      path: pathModels.map((sheetModel) => sheetModel.ref),
      userId: userModel.id,
      isOverride: this.isManagerForUser(userModel),
      boardIds: boardMembersCanRead ? memberBoardIds : null,
      memberBoardIds,
    });
  }

  deleteRelated() {
    this.permissions.delete();
  }

  deleteWithRelated() {
    // The tabs of the sheet go with it
    this.getClass()
      .all()
      .toModelArray()
      .filter((sheetModel) => sheetModel.parentId === this.id)
      .forEach((sheetModel) => sheetModel.deleteWithRelated());

    this.deleteRelated();
    this.delete();
  }
}
