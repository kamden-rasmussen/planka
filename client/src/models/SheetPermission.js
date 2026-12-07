/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import ActionTypes from '../constants/ActionTypes';

export default class extends BaseModel {
  static modelName = 'SheetPermission';

  static fields = {
    id: attr(),
    canRead: attr(),
    canWrite: attr(),
    canDelete: attr(),
    isAdmin: attr(),
    sheetId: fk({
      to: 'Sheet',
      as: 'sheet',
      relatedName: 'permissions',
    }),
    userId: fk({
      to: 'User',
      as: 'user',
      relatedName: 'sheetPermissions',
    }),
  };

  static reducer({ type, payload }, SheetPermission) {
    switch (type) {
      case ActionTypes.SHEETS_FETCH__SUCCESS:
      case ActionTypes.SHEET_FETCH__SUCCESS:
        if (payload.sheetPermissions) {
          payload.sheetPermissions.forEach((sheetPermission) => {
            SheetPermission.upsert(sheetPermission);
          });
        }

        break;
      case ActionTypes.SHEET_PERMISSION_CREATE:
      case ActionTypes.SHEET_PERMISSION_CREATE_HANDLE:
      case ActionTypes.SHEET_PERMISSION_UPDATE__SUCCESS:
      case ActionTypes.SHEET_PERMISSION_UPDATE_HANDLE:
        SheetPermission.upsert(payload.sheetPermission);

        break;
      case ActionTypes.SHEET_PERMISSION_CREATE__SUCCESS:
        SheetPermission.withId(payload.localId).delete();
        SheetPermission.upsert(payload.sheetPermission);

        break;
      case ActionTypes.SHEET_PERMISSION_CREATE__FAILURE:
        SheetPermission.withId(payload.localId).delete();

        break;
      case ActionTypes.SHEET_PERMISSION_UPDATE:
        SheetPermission.withId(payload.id).update(payload.data);

        break;
      case ActionTypes.SHEET_PERMISSION_UPDATE__FAILURE: {
        const sheetPermissionModel = SheetPermission.withId(payload.id);

        if (sheetPermissionModel && payload.prevData) {
          sheetPermissionModel.update(payload.prevData);
        }

        break;
      }
      case ActionTypes.SHEET_PERMISSION_DELETE: {
        const sheetPermissionModel = SheetPermission.withId(payload.id);

        if (sheetPermissionModel) {
          sheetPermissionModel.delete();
        }

        break;
      }
      case ActionTypes.SHEET_PERMISSION_DELETE__SUCCESS:
      case ActionTypes.SHEET_PERMISSION_DELETE_HANDLE: {
        const sheetPermissionModel = SheetPermission.withId(payload.sheetPermission.id);

        if (sheetPermissionModel) {
          sheetPermissionModel.delete();
        }

        break;
      }
      case ActionTypes.USER_DELETE:
      case ActionTypes.USER_DELETE__SUCCESS:
      case ActionTypes.USER_DELETE_HANDLE: {
        const userId = type === ActionTypes.USER_DELETE ? payload.id : payload.user.id;

        SheetPermission.filter({
          userId,
        }).delete();

        break;
      }
      default:
    }
  }
}
