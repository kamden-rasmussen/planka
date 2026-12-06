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
        .map((page) => ({
          id: page.id,
          parentId: page.parentId,
          position: page.position,
          name: page.name,
          isPersisted: !isLocalId(page.id),
        })),
  );

export const selectPagesForTreeByProjectId = makeSelectPagesForTreeByProjectId();

/*
 * Projects shown on the pages home: every project with an accessible page,
 * plus every project where the current user may create a root page.
 */
export const selectPagesHomeGroupsForCurrentUser = createSelector(
  orm,
  (state) => selectCurrentUserId(state),
  ({ User, Project, Page }, currentUserId) => {
    const userModel = User.withId(currentUserId);

    if (!userModel) {
      return [];
    }

    const isAdmin = userModel.role === UserRoles.ADMIN;
    const pagesByProjectId = {};

    Page.all()
      .toRefArray()
      .forEach((page) => {
        if (!pagesByProjectId[page.projectId]) {
          pagesByProjectId[page.projectId] = [];
        }

        pagesByProjectId[page.projectId].push(page);
      });

    const projectIds = new Set(Object.keys(pagesByProjectId));

    userModel.getProjectsModelArray().forEach((projectModel) => {
      if (isAdmin || projectModel.hasManagerWithUserId(currentUserId)) {
        projectIds.add(projectModel.id);
      }
    });

    return [...projectIds]
      .map((projectId) => {
        const projectModel = Project.withId(projectId);
        const pages = pagesByProjectId[projectId] || [];
        const pageIds = new Set(pages.map((page) => page.id));

        return {
          projectId,
          projectName: projectModel ? projectModel.name : null,
          canAdd: !!projectModel && (isAdmin || projectModel.hasManagerWithUserId(currentUserId)),
          rootPageIds: pages
            .filter((page) => !page.parentId || !pageIds.has(page.parentId))
            .sort(comparePages)
            .map((page) => page.id),
          pagesTotal: pages.length,
        };
      })
      .sort((a, b) => (a.projectName || '').localeCompare(b.projectName || ''));
  },
);

export const makeSelectCurrentUserRoleForPage = () =>
  createSelector(
    orm,
    (_, id) => id,
    (state) => selectCurrentUserId(state),
    ({ User, Page }, id, currentUserId) => {
      const pageModel = Page.withId(id);
      const userModel = User.withId(currentUserId);

      if (!pageModel || !userModel) {
        return null;
      }

      return pageModel.getRoleForUser(userModel);
    },
  );

export const selectCurrentUserRoleForPage = makeSelectCurrentUserRoleForPage();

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

export const selectIsCurrentUserManagerForProjectPages = createSelector(
  orm,
  (_, projectId) => projectId,
  (state) => selectCurrentUserId(state),
  ({ User, Project }, projectId, currentUserId) => {
    const userModel = User.withId(currentUserId);

    if (!userModel) {
      return false;
    }

    if (userModel.role === UserRoles.ADMIN) {
      return true;
    }

    const projectModel = Project.withId(projectId);
    return !!projectModel && projectModel.hasManagerWithUserId(currentUserId);
  },
);

// Ids of the project's pages the current user may edit (editor role on the root, or manager).
export const makeSelectEditablePageIdsByProjectId = () =>
  createSelector(
    orm,
    (_, projectId) => projectId,
    (state) => selectCurrentUserId(state),
    ({ User, Page }, projectId, currentUserId) => {
      const userModel = User.withId(currentUserId);

      if (!userModel) {
        return [];
      }

      return Page.filter({
        projectId,
      })
        .toModelArray()
        .filter((pageModel) => pageModel.isEditableForUser(userModel))
        .map((pageModel) => pageModel.id);
    },
  );

export const selectEditablePageIdsByProjectId = makeSelectEditablePageIdsByProjectId();

export const makeSelectMembershipsForPage = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ Page }, id) => {
      const pageModel = Page.withId(id);

      if (!pageModel) {
        return [];
      }

      return pageModel
        .getMembershipsQuerySet()
        .toModelArray()
        .filter((pageMembershipModel) => !!pageMembershipModel.user)
        .map((pageMembershipModel) => ({
          ...pageMembershipModel.ref,
          isPersisted: !isLocalId(pageMembershipModel.id),
          user: pageMembershipModel.user.ref,
        }));
    },
  );

export const selectMembershipsForPage = makeSelectMembershipsForPage();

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

export default {
  selectIsPagesFetching,
  selectIsPagesFetched,
  makeSelectPageById,
  selectPageById,
  selectCurrentPage,
  makeSelectPagesForTreeByProjectId,
  selectPagesForTreeByProjectId,
  selectPagesHomeGroupsForCurrentUser,
  makeSelectCurrentUserRoleForPage,
  selectCurrentUserRoleForPage,
  makeSelectIsCurrentUserManagerForPage,
  selectIsCurrentUserManagerForPage,
  selectIsCurrentUserManagerForProjectPages,
  makeSelectEditablePageIdsByProjectId,
  selectEditablePageIdsByProjectId,
  makeSelectMembershipsForPage,
  selectMembershipsForPage,
  selectRootPageIdForPage,
  selectIsCurrentPageWithinPage,
};
