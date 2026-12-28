/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// { kind: 'card' | 'board', id } of a card or board reference, or null
// eslint-disable-next-line import/prefer-default-export
export const parseReferencePath = (path, basePath = '') => {
  if (!path || !path.startsWith(`${basePath}/`)) {
    return null;
  }

  const match = /^\/(card|board)s\/(\d+)$/.exec(path.slice(basePath.length));

  return match ? { kind: match[1], id: match[2] } : null;
};
