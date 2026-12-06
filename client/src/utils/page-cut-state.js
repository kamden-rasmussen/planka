/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Remembers which YFM cut blocks are open, per page, in localStorage.
 * State shape: { [cutIndex]: true|false }, where cutIndex is the position of
 * the cut among all cuts of the rendered page (document order, nested included).
 * Storage may be unavailable (Safari private mode, blocked site data), so every
 * access is wrapped and failures fall back to "nothing remembered".
 */

const KEY_PREFIX = 'planka.pages.cuts.';

export const CUT_SELECTOR = 'details.yfm-cut';

const getKey = (pageId) => `${KEY_PREFIX}${pageId}`;

// Accessing window.localStorage itself can throw, so it is resolved inside try.
const getStorage = (storage) => storage || window.localStorage;

export const readCutState = (pageId, storage) => {
  try {
    const value = getStorage(storage).getItem(getKey(pageId));

    if (!value) {
      return {};
    }

    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

export const writeCutState = (pageId, state, storage) => {
  try {
    if (Object.keys(state).length === 0) {
      getStorage(storage).removeItem(getKey(pageId));
    } else {
      getStorage(storage).setItem(getKey(pageId), JSON.stringify(state));
    }
  } catch {
    /* empty */
  }
};

export const getCutElements = (container) =>
  container ? Array.from(container.querySelectorAll(CUT_SELECTOR)) : [];

export const applyCutState = (container, state) => {
  getCutElements(container).forEach((element, index) => {
    if (state[index] !== undefined) {
      // eslint-disable-next-line no-param-reassign
      element.open = !!state[index];
    }
  });
};

export const collectCutState = (container) =>
  getCutElements(container).reduce(
    (result, element, index) => ({
      ...result,
      [index]: element.open,
    }),
    {},
  );

export const setAllCutsOpen = (container, isOpen) => {
  getCutElements(container).forEach((element) => {
    // eslint-disable-next-line no-param-reassign
    element.open = isOpen;
  });

  return collectCutState(container);
};
