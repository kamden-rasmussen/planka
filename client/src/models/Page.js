/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { attr, fk } from 'redux-orm';

import BaseModel from './BaseModel';
import { isLocalId } from '../utils/local-id';
import ActionTypes from '../constants/ActionTypes';
import { UserRoles } from '../constants/Enums';
import { computePagePermissions } from '../utils/page-permissions';

export default class extends BaseModel {
  static modelName = 'Page';

  static fields = {
    id: attr(),
    position: attr(),
    name: attr(),
    content: attr(),
    openCuts: attr(), // keys of the open toggles, shared by everyone reading the page
    boardMembersCanWrite: attr(), // a root page: everyone on its board can edit it
    isTab: attr(), // a tab of the parent page (in its tab bar, not in the page tree)
    tabName: attr(), // label of the page's own (first) tab, null for the default
    boardId: attr(),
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
      relatedName: 'pages',
    }),
    parentId: fk({
      to: 'Page',
      as: 'parent',
      relatedName: 'children',
    }),
  };

  static reducer({ type, payload }, Page) {
    switch (type) {
      case ActionTypes.PAGES_FETCH__SUCCESS: {
        const pageIds = new Set(payload.pages.map((page) => page.id));

        // Drop persisted pages that are no longer accessible (e.g. after a reconnect).
        Page.all()
          .toModelArray()
          .forEach((pageModel) => {
            if (!pageIds.has(pageModel.id) && !isLocalId(pageModel.id)) {
              pageModel.delete();
            }
          });

        payload.pages.forEach((page) => {
          Page.upsert(page);
        });

        break;
      }
      case ActionTypes.PAGE_FETCH: {
        const pageModel = Page.withId(payload.id);

        if (pageModel) {
          pageModel.update({
            isFetching: true,
          });
        }

        break;
      }
      case ActionTypes.PAGE_FETCH__SUCCESS:
        Page.upsert({
          ...payload.page,
          isFetching: false,
        });

        break;
      case ActionTypes.PAGE_FETCH__FAILURE: {
        const pageModel = Page.withId(payload.id);

        if (pageModel) {
          if (payload.isNotFound) {
            pageModel.deleteWithRelated();
          } else {
            pageModel.update({
              isFetching: false,
            });
          }
        }

        break;
      }
      case ActionTypes.PAGE_CREATE:
      case ActionTypes.PAGE_CREATE_HANDLE:
        Page.upsert(payload.page);

        break;
      case ActionTypes.PAGE_UPDATE__SUCCESS:
      case ActionTypes.PAGE_UPDATE_HANDLE: {
        // Repositioning broadcasts partial items ({ id, position }), upsert merges them.
        Page.upsert(payload.page);

        break;
      }
      case ActionTypes.PAGE_CREATE__SUCCESS:
        Page.withId(payload.localId).delete();
        Page.upsert(payload.page);

        break;
      case ActionTypes.PAGE_CREATE__FAILURE:
        Page.withId(payload.localId).delete();

        break;
      case ActionTypes.PAGE_UPDATE: {
        const pageModel = Page.withId(payload.id);

        if (pageModel) {
          pageModel.update(payload.data);
        }

        break;
      }
      case ActionTypes.PAGE_UPDATE__FAILURE: {
        const pageModel = Page.withId(payload.id);

        if (pageModel && payload.prevData) {
          pageModel.update(payload.prevData);
        }

        break;
      }
      case ActionTypes.PAGE_DUPLICATE__SUCCESS:
        Page.upsert(payload.page);

        if (payload.pages) {
          payload.pages.forEach((page) => {
            Page.upsert(page);
          });
        }

        break;
      case ActionTypes.PAGE_DELETE: {
        const pageModel = Page.withId(payload.id);

        if (pageModel) {
          pageModel.deleteWithRelated();
        }

        break;
      }
      case ActionTypes.PAGE_DELETE__SUCCESS:
      case ActionTypes.PAGE_DELETE_HANDLE: {
        const pageModel = Page.withId(payload.page.id);

        if (pageModel) {
          pageModel.deleteWithRelated();
        }

        break;
      }
      case ActionTypes.PROJECT_DELETE:
      case ActionTypes.PROJECT_DELETE__SUCCESS:
      case ActionTypes.PROJECT_DELETE_HANDLE: {
        const projectId = type === ActionTypes.PROJECT_DELETE ? payload.id : payload.project.id;

        Page.filter({
          projectId,
        })
          .toModelArray()
          .forEach((pageModel) => {
            pageModel.permissions.delete();
            pageModel.delete();
          });

        break;
      }
      default:
    }
  }

  getChildrenQuerySet() {
    return this.children.orderBy(['position', 'id.length', 'id']);
  }

  getRootModel() {
    let pageModel = this;
    const visitedIds = new Set();

    while (pageModel.parentId && !visitedIds.has(pageModel.id)) {
      visitedIds.add(pageModel.id);

      const parentModel = pageModel.parent;

      if (!parentModel) {
        break;
      }

      pageModel = parentModel;
    }

    return pageModel;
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

  // The page followed by its known ancestors, closest first
  getPathModelArray() {
    const pageModels = [];
    const visitedIds = new Set();

    let pageModel = this;

    while (pageModel && !visitedIds.has(pageModel.id)) {
      visitedIds.add(pageModel.id);
      pageModels.push(pageModel);

      pageModel = pageModel.parentId ? pageModel.parent : null;
    }

    return pageModels;
  }

  isManagerForUser(userModel) {
    if (userModel.role === UserRoles.ADMIN) {
      return true;
    }

    const projectModel = this.project;

    return !!projectModel && projectModel.hasManagerWithUserId(userModel.id);
  }

  // { canRead, canWrite, canDelete, canManage, isOwner } (see utils/page-permissions.js)
  // `boardMembersCanReadPages` is the instance setting: board members can read the page when it is
  // filed under their board.
  getPermissionsForUser(userModel, boardMembersCanReadPages = false) {
    const pathModels = this.getPathModelArray();
    const grantByPageId = {};

    pathModels.forEach((pageModel) => {
      const pagePermissionModel = pageModel.getPermissionModelForUser(userModel.id);

      if (pagePermissionModel) {
        grantByPageId[pageModel.id] = pagePermissionModel.ref;
      }
    });

    const memberBoardIds = userModel.boardMemberships
      .toRefArray()
      .map((boardMembership) => boardMembership.boardId);

    return computePagePermissions({
      grantByPageId,
      path: pathModels.map((pageModel) => pageModel.ref),
      userId: userModel.id,
      isOverride: this.isManagerForUser(userModel),
      boardIds: boardMembersCanReadPages ? memberBoardIds : null,
      memberBoardIds,
    });
  }

  isDescendantOf(pageId) {
    let pageModel = this.parent;
    const visitedIds = new Set();

    while (pageModel && !visitedIds.has(pageModel.id)) {
      if (pageModel.id === pageId) {
        return true;
      }

      visitedIds.add(pageModel.id);
      pageModel = pageModel.parent;
    }

    return false;
  }

  deleteRelated() {
    this.children.toModelArray().forEach((pageModel) => {
      pageModel.deleteWithRelated();
    });

    this.permissions.delete();
  }

  deleteWithRelated() {
    this.deleteRelated();
    this.delete();
  }
}
