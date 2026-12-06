/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createSelector } from 'redux-orm';

import orm from '../orm';
import { isLocalId } from '../utils/local-id';

export const makeSelectPageMembershipById = () =>
  createSelector(
    orm,
    (_, id) => id,
    ({ PageMembership }, id) => {
      const pageMembershipModel = PageMembership.withId(id);

      if (!pageMembershipModel) {
        return pageMembershipModel;
      }

      return {
        ...pageMembershipModel.ref,
        isPersisted: !isLocalId(pageMembershipModel.id),
      };
    },
  );

export const selectPageMembershipById = makeSelectPageMembershipById();

export default {
  makeSelectPageMembershipById,
  selectPageMembershipById,
};
