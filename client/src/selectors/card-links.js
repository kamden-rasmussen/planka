/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { isLocalId } from '../utils/local-id';

export const selectCardLinkById = createSelector(
  orm,
  (_, id) => id,
  ({ CardLink }, id) => {
    const cardLinkModel = CardLink.withId(id);

    return cardLinkModel ? cardLinkModel.ref : cardLinkModel;
  },
);

// Oldest first
export const makeSelectCardLinksByCardId = () =>
  createSelector(
    orm,
    (_, cardId) => cardId,
    ({ Card }, cardId) => {
      const cardModel = Card.withId(cardId);

      if (!cardModel) {
        return [];
      }

      return cardModel.links
        .orderBy(['id.length', 'id'])
        .toRefArray()
        .map((cardLink) => ({
          ...cardLink,
          isPersisted: !isLocalId(cardLink.id),
        }));
    },
  );

export const selectCardLinksByCardId = makeSelectCardLinksByCardId();

export const makeSelectCardLinksTotalByCardId = () =>
  createSelector(
    orm,
    (_, cardId) => cardId,
    ({ Card }, cardId) => {
      const cardModel = Card.withId(cardId);

      return cardModel ? cardModel.links.count() : 0;
    },
  );

export const selectCardLinksTotalByCardId = makeSelectCardLinksTotalByCardId();

// The pages and sheets (not tabs) of the project the current user can read (those fetched), as link targets:
// { type, id, name, path, updatedAt }, most recently updated first
export const selectLinkTargetsByProjectId = createSelector(
  orm,
  (_, projectId) => projectId,
  ({ Page, Sheet }, projectId) => {
    const pages = Page.all()
      .filter({ projectId })
      .toRefArray()
      .filter((page) => page.name !== undefined);

    // Tabs are linked through the page or sheet they belong to
    const isNotTab = (item) => !item.isTab;

    const pageById = Object.fromEntries(pages.map((page) => [page.id, page]));

    const getPath = (page) => {
      const path = [];

      for (let parent = pageById[page.parentId]; parent; parent = pageById[parent.parentId]) {
        path.unshift(parent.name);
      }

      return path;
    };

    const byRecency = (a, b) =>
      new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);

    return [
      ...pages
        .filter((page) => !isLocalId(page.id) && isNotTab(page))
        .map((page) => ({
          type: 'page',
          id: page.id,
          name: page.name,
          path: getPath(page),
          updatedAt: page.updatedAt || page.createdAt,
        }))
        .sort(byRecency),
      ...Sheet.all()
        .filter({ projectId })
        .toRefArray()
        .filter((sheet) => !isLocalId(sheet.id) && isNotTab(sheet))
        .map((sheet) => ({
          type: 'sheet',
          id: sheet.id,
          name: sheet.name,
          path: [],
          updatedAt: sheet.updatedAt || sheet.createdAt,
        }))
        .sort(byRecency),
    ];
  },
);

export default {
  selectCardLinkById,
  makeSelectCardLinksByCardId,
  selectCardLinksByCardId,
  makeSelectCardLinksTotalByCardId,
  selectCardLinksTotalByCardId,
  selectLinkTargetsByProjectId,
};
