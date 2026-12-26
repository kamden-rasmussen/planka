/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure page permission rules (mirrored by client/src/utils/page-permissions.js). A thin wrapper
// over the shared object rules in ./object-permissions.js.

const objectPermissions = require('./object-permissions');

module.exports = {
  isBoardReader: objectPermissions.isBoardReader,
  isBoardWriter: objectPermissions.isBoardWriter,
  makeEmptyPermissions: objectPermissions.makeEmptyPermissions,
  getGrantRights: objectPermissions.getGrantRights,
  getPagePath: objectPermissions.getObjectPath,
  computePermissions: ({ grantByPageId, ...rest }) =>
    objectPermissions.computePermissions({ ...rest, grantByObjectId: grantByPageId }),
  getReaderUserIds: objectPermissions.getReaderUserIds,
};
