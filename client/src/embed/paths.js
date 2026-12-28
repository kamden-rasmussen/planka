/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The route of the embedded page editor, `<BASE_PATH>/embed/pages/:id`, and the return to it after
// signing in

const RETURN_KEY = 'embedReturn';
const RETURN_TTL = 15 * 60 * 1000;

export const getEmbedPageId = (pathname, basePath = '') => {
  if (!pathname.startsWith(`${basePath}/`)) {
    return null;
  }

  const match = /^\/embed\/pages\/(\d+)\/?$/.exec(pathname.slice(basePath.length));
  return match ? match[1] : null;
};

export const isEmbedPath = (pathname, basePath = '') => pathname.startsWith(`${basePath}/embed/`);

// Only a path is stored (never a credential), and only an embed page is ever returned to
export const saveReturnPath = (storage, path, now = Date.now()) => {
  storage.setItem(RETURN_KEY, JSON.stringify({ path, expiresAt: now + RETURN_TTL }));
};

export const takeReturnPath = (storage, basePath = '', now = Date.now()) => {
  const value = storage.getItem(RETURN_KEY);

  if (!value) {
    return null;
  }

  storage.removeItem(RETURN_KEY);

  try {
    const { path, expiresAt } = JSON.parse(value);

    return expiresAt > now && getEmbedPageId(path, basePath) ? path : null;
  } catch {
    return null;
  }
};
