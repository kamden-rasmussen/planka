/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure page permission rules (mirrors server/utils/page-permissions.js). A thin wrapper over the
// shared object rules in ./object-permissions.js.

import {
  EMPTY_PERMISSIONS,
  getGrantRights,
  getObjectPath,
  isBoardReader,
  computeObjectPermissions,
  normalizeGrantRights,
  toggleGrantRight,
} from './object-permissions';

export const EMPTY_PAGE_PERMISSIONS = EMPTY_PERMISSIONS;
export const getPagePath = getObjectPath;
export const computePagePermissions = ({ grantByPageId, ...rest }) =>
  computeObjectPermissions({ ...rest, grantByObjectId: grantByPageId });

export { getGrantRights, isBoardReader, normalizeGrantRights, toggleGrantRight };
