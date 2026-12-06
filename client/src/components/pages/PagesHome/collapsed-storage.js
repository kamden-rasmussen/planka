/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const KEY = 'planka.pages.collapsedProjectIds';

export const readCollapsedProjectIds = () => {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

export const writeCollapsedProjectIds = (ids) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* empty */
  }
};
