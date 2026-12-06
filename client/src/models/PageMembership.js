/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import ActionTypes from '../constants/ActionTypes';

export default class extends BaseModel {
  static modelName = 'PageMembership';

  static fields = {
    id: attr(),
    role: attr(),
    pageId: fk({
      to: 'Page',
      as: 'page',
      relatedName: 'memberships',
    }),
    userId: fk({
      to: 'User',
      as: 'user',
      relatedName: 'pageMemberships',
    }),
  };

  static reducer({ type, payload }, PageMembership) {
    switch (type) {
      case ActionTypes.PAGES_FETCH__SUCCESS:
      case ActionTypes.PAGE_FETCH__SUCCESS:
      case ActionTypes.PAGE_CREATE__SUCCESS:
      case ActionTypes.PAGE_DUPLICATE__SUCCESS:
        if (payload.pageMemberships) {
          payload.pageMemberships.forEach((pageMembership) => {
            PageMembership.upsert(pageMembership);
          });
        }

        break;
      case ActionTypes.PAGE_MEMBERSHIP_CREATE:
      case ActionTypes.PAGE_MEMBERSHIP_CREATE_HANDLE:
      case ActionTypes.PAGE_MEMBERSHIP_UPDATE__SUCCESS:
      case ActionTypes.PAGE_MEMBERSHIP_UPDATE_HANDLE:
        PageMembership.upsert(payload.pageMembership);

        break;
      case ActionTypes.PAGE_MEMBERSHIP_CREATE__SUCCESS:
        PageMembership.withId(payload.localId).delete();
        PageMembership.upsert(payload.pageMembership);

        break;
      case ActionTypes.PAGE_MEMBERSHIP_CREATE__FAILURE:
        PageMembership.withId(payload.localId).delete();

        break;
      case ActionTypes.PAGE_MEMBERSHIP_UPDATE:
        PageMembership.withId(payload.id).update(payload.data);

        break;
      case ActionTypes.PAGE_MEMBERSHIP_DELETE: {
        const pageMembershipModel = PageMembership.withId(payload.id);

        if (pageMembershipModel) {
          pageMembershipModel.delete();
        }

        break;
      }
      case ActionTypes.PAGE_MEMBERSHIP_DELETE__SUCCESS:
      case ActionTypes.PAGE_MEMBERSHIP_DELETE_HANDLE: {
        const pageMembershipModel = PageMembership.withId(payload.pageMembership.id);

        if (pageMembershipModel) {
          pageMembershipModel.delete();
        }

        break;
      }
      case ActionTypes.USER_DELETE:
      case ActionTypes.USER_DELETE__SUCCESS:
      case ActionTypes.USER_DELETE_HANDLE: {
        const userId = type === ActionTypes.USER_DELETE ? payload.id : payload.user.id;

        PageMembership.filter({
          userId,
        }).delete();

        break;
      }
      default:
    }
  }
}
