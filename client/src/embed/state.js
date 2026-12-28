/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// What the embedded page shows, from how loading went and what is known of the page

export const LoadStatuses = {
  LOADING: 'loading',
  LOADED: 'loaded',
  OFFLINE: 'offline',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'notFound',
  DELETED: 'deleted',
  FAILED: 'failed',
};

const STATUS_BY_ERROR_CODE = {
  E_UNAUTHORIZED: LoadStatuses.UNAUTHORIZED,
  E_FORBIDDEN: LoadStatuses.FORBIDDEN,
  E_NOT_FOUND: LoadStatuses.NOT_FOUND,
  E_MISSING_OR_INVALID_PARAMS: LoadStatuses.NOT_FOUND, // an id that cannot be a page
  E_TIMEOUT: LoadStatuses.OFFLINE,
};

// `fetch` rejects with a TypeError without a connection, and `response.json()` with a SyntaxError
// when something else (a proxy, a restarting server) answers
export const getLoadErrorStatus = (error) => {
  if (error && STATUS_BY_ERROR_CODE[error.code]) {
    return STATUS_BY_ERROR_CODE[error.code];
  }

  return error instanceof TypeError || error instanceof SyntaxError
    ? LoadStatuses.OFFLINE
    : LoadStatuses.FAILED;
};

// The terminal statuses, reported to the app as `error` messages
export const getErrorMessageCode = (status) =>
  ({
    [LoadStatuses.UNAUTHORIZED]: 'unauthorized',
    [LoadStatuses.FORBIDDEN]: 'forbidden',
    [LoadStatuses.NOT_FOUND]: 'not_found',
    [LoadStatuses.DELETED]: 'not_found',
    [LoadStatuses.FAILED]: 'failed',
  })[status] || null;

// What became of a loaded page: gone from the store (deleted), or no longer readable
export const getPageStatus = ({ hasPage, canRead }) => {
  if (!hasPage) {
    return LoadStatuses.DELETED;
  }

  return canRead ? LoadStatuses.LOADED : LoadStatuses.NOT_FOUND;
};

// Trying again only helps when something may be different: not for a page that is not there
export const canRetry = (status) =>
  status === LoadStatuses.OFFLINE || status === LoadStatuses.FAILED;

export const getBanner = ({ isDisconnected, canWrite, hasLostChanges }) => {
  if (hasLostChanges) {
    return 'changesLost';
  }

  if (isDisconnected) {
    return 'reconnecting';
  }

  return canWrite ? null : 'viewOnly';
};

export const getSaveStatus = ({ isDisconnected, hasUnsentChanges, saveState }) => {
  if (isDisconnected) {
    return hasUnsentChanges ? 'notSaved' : 'offline';
  }

  return saveState;
};
