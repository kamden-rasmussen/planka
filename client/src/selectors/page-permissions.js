/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { isLocalId } from '../utils/local-id';

export const makeSelectPagePermissionById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ PagePermission }, id) => {
      const pagePermissionModel = PagePermission.withId(id);

      if (!pagePermissionModel) {
        return pagePermissionModel;
      }

      return {
        ...pagePermissionModel.ref,
        isPersisted: !isLocalId(pagePermissionModel.id),
      };
    },
  );

export const selectPagePermissionById = makeSelectPagePermissionById();

export default {
  makeSelectPagePermissionById,
  selectPagePermissionById,
};
