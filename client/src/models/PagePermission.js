/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import ActionTypes from '../constants/ActionTypes';

export default class extends BaseModel {
  static modelName = 'PagePermission';

  static fields = {
    id: attr(),
    canRead: attr(),
    canComment: attr(),
    canWrite: attr(),
    canDelete: attr(),
    isAdmin: attr(),
    pageId: fk({
      to: 'Page',
      as: 'page',
      relatedName: 'permissions',
    }),
    userId: fk({
      to: 'User',
      as: 'user',
      relatedName: 'pagePermissions',
    }),
  };

  static reducer({ type, payload }, PagePermission) {
    switch (type) {
      case ActionTypes.PAGES_FETCH__SUCCESS:
      case ActionTypes.PAGE_FETCH__SUCCESS:
        if (payload.pagePermissions) {
          payload.pagePermissions.forEach((pagePermission) => {
            PagePermission.upsert(pagePermission);
          });
        }

        break;
      case ActionTypes.PAGE_PERMISSION_CREATE:
      case ActionTypes.PAGE_PERMISSION_CREATE_HANDLE:
      case ActionTypes.PAGE_PERMISSION_UPDATE__SUCCESS:
      case ActionTypes.PAGE_PERMISSION_UPDATE_HANDLE:
        PagePermission.upsert(payload.pagePermission);

        break;
      case ActionTypes.PAGE_PERMISSION_CREATE__SUCCESS:
        PagePermission.withId(payload.localId).delete();
        PagePermission.upsert(payload.pagePermission);

        break;
      case ActionTypes.PAGE_PERMISSION_CREATE__FAILURE:
        PagePermission.withId(payload.localId).delete();

        break;
      case ActionTypes.PAGE_PERMISSION_UPDATE:
        PagePermission.withId(payload.id).update(payload.data);

        break;
      case ActionTypes.PAGE_PERMISSION_UPDATE__FAILURE: {
        const pagePermissionModel = PagePermission.withId(payload.id);

        if (pagePermissionModel && payload.prevData) {
          pagePermissionModel.update(payload.prevData);
        }

        break;
      }
      case ActionTypes.PAGE_PERMISSION_DELETE: {
        const pagePermissionModel = PagePermission.withId(payload.id);

        if (pagePermissionModel) {
          pagePermissionModel.delete();
        }

        break;
      }
      case ActionTypes.PAGE_PERMISSION_DELETE__SUCCESS:
      case ActionTypes.PAGE_PERMISSION_DELETE_HANDLE: {
        const pagePermissionModel = PagePermission.withId(payload.pagePermission.id);

        if (pagePermissionModel) {
          pagePermissionModel.delete();
        }

        break;
      }
      case ActionTypes.USER_DELETE:
      case ActionTypes.USER_DELETE__SUCCESS:
      case ActionTypes.USER_DELETE_HANDLE: {
        const userId = type === ActionTypes.USER_DELETE ? payload.id : payload.user.id;

        PagePermission.filter({
          userId,
        }).delete();

        break;
      }
      default:
    }
  }
}
