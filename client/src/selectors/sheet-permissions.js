/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { isLocalId } from '../utils/local-id';

export const makeSelectSheetPermissionById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ SheetPermission }, id) => {
      const sheetPermissionModel = SheetPermission.withId(id);

      if (!sheetPermissionModel) {
        return sheetPermissionModel;
      }

      return {
        ...sheetPermissionModel.ref,
        isPersisted: !isLocalId(sheetPermissionModel.id),
      };
    },
  );

export const selectSheetPermissionById = makeSelectSheetPermissionById();

export default {
  makeSelectSheetPermissionById,
  selectSheetPermissionById,
};
