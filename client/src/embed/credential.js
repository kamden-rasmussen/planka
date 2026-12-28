/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * The credential the app hands to the embedded page in `window.__PLANKA_EMBED__`. It is read once,
 * the global is deleted and it is kept in memory only: never in a URL, a log, a cookie or storage.
 */

export const CREDENTIAL_GLOBAL = '__PLANKA_EMBED__';

let credential = null;

const isFilled = (value) => typeof value === 'string' && value.length > 0;

// { apiKey } | { accessToken } | null
export const takeCredential = (target) => {
  const value = target[CREDENTIAL_GLOBAL];

  if (value === undefined) {
    return credential;
  }

  try {
    delete target[CREDENTIAL_GLOBAL]; // eslint-disable-line no-param-reassign
  } catch {
    target[CREDENTIAL_GLOBAL] = undefined; // eslint-disable-line no-param-reassign
  }

  if (value && isFilled(value.apiKey)) {
    credential = { apiKey: value.apiKey };
  } else if (value && isFilled(value.accessToken)) {
    credential = { accessToken: value.accessToken };
  } else {
    credential = null;
  }

  return credential;
};

export const getCredential = () => credential;

export const clearCredential = () => {
  credential = null;
};

// Headers of every request: the app's credential when there is one, else the session's token
export const getAuthHeaders = (sessionAccessToken) => {
  if (credential && credential.apiKey) {
    return { 'X-API-Key': credential.apiKey };
  }

  return {
    Authorization: `Bearer ${credential ? credential.accessToken : sessionAccessToken}`,
  };
};
