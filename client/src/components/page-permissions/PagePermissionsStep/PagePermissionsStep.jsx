/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';

import api from '../../../api';
import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import ObjectPermissionsStep from './ObjectPermissionsStep';

// Plugs pages into the object-type-agnostic ObjectPermissionsStep. (Sheets provide their own
// adapter of the same shape.)
const pageAdapter = {
  useData(pageId) {
    const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
    const selectPermissions = useMemo(
      () => selectors.makeSelectCurrentUserPermissionsForPage(),
      [],
    );
    const selectGrants = useMemo(() => selectors.makeSelectPermissionsForPage(), []);
    const selectIsManager = useMemo(() => selectors.makeSelectIsCurrentUserManagerForPage(), []);
    const selectBoardAccess = useMemo(() => selectors.makeSelectBoardAccessByPageId(), []);

    return {
      object: useSelector((state) => selectPageById(state, pageId)),
      permissions: useSelector((state) => selectPermissions(state, pageId)),
      grants: useSelector((state) => selectGrants(state, pageId)),
      // Instance admin or project manager
      isManager: useSelector((state) => selectIsManager(state, pageId)),
      // The board whose members can edit a root page (null for sub-pages and pages without one)
      boardAccess: useSelector((state) => selectBoardAccess(state, pageId)),
    };
  },

  withComment: true,
  setBoardAccess: (pageId, isOn) => entryActions.updatePage(pageId, { boardMembersCanWrite: isOn }),
  getInheritedLabel: (grant) => grant.page.name,
  createGrant: (pageId, data) => entryActions.createPagePermission(pageId, data),
  updateGrant: (id, data) => entryActions.updatePagePermission(id, data),
  deleteGrant: (id) => entryActions.deletePagePermission(id),
  transferOwnership: (pageId, ownerUserId) => entryActions.updatePage(pageId, { ownerUserId }),
  searchShareableUsers: (pageId, search, headers) =>
    api.getPageShareableUsers(pageId, search, headers),
  handleShareableUsersFetch: (items) => entryActions.handlePageShareableUsersFetch(items),

  labels: {
    title: 'common.pagePermissions',
    confirmTransfer: 'common.areYouSureYouWantToTransferPageOwnership',
    confirmRemove: 'common.areYouSureYouWantToRemoveAccessToPage',
    leaveTitle: 'common.leavePage',
    leaveContent: 'common.areYouSureYouWantToLeavePage',
    leaveButton: 'action.leavePage',
    inherited: 'common.inheritedFromParentPages',
    rightsHint: 'common.pageRightsAreInherited',
  },
};

const PagePermissionsStep = React.memo(({ pageId, onClose }) => (
  <ObjectPermissionsStep objectId={pageId} adapter={pageAdapter} onClose={onClose} />
));

PagePermissionsStep.propTypes = {
  pageId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default PagePermissionsStep;
