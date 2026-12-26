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
import { ObjectPermissionsStep } from '../../page-permissions/PagePermissionsStep';

// Plugs sheets into the object-type-agnostic ObjectPermissionsStep (as pageAdapter does for pages)
const sheetAdapter = {
  useData(sheetId) {
    const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);
    const selectPermissions = useMemo(
      () => selectors.makeSelectCurrentUserPermissionsForSheet(),
      [],
    );
    const selectGrants = useMemo(() => selectors.makeSelectPermissionsForSheet(), []);
    const selectIsManager = useMemo(() => selectors.makeSelectIsCurrentUserManagerForSheet(), []);
    const selectBoardAccess = useMemo(() => selectors.makeSelectBoardAccessBySheetId(), []);

    return {
      object: useSelector((state) => selectSheetById(state, sheetId)),
      permissions: useSelector((state) => selectPermissions(state, sheetId)),
      grants: useSelector((state) => selectGrants(state, sheetId)),
      isManager: useSelector((state) => selectIsManager(state, sheetId)),
      // The board whose members can edit the sheet (null for tabs and sheets without one)
      boardAccess: useSelector((state) => selectBoardAccess(state, sheetId)),
    };
  },

  setBoardAccess: (sheetId, isOn) =>
    entryActions.updateSheet(sheetId, { boardMembersCanWrite: isOn }),
  getInheritedLabel: (grant) => grant.sheet.name,
  createGrant: (sheetId, data) => entryActions.createSheetPermission(sheetId, data),
  updateGrant: (id, data) => entryActions.updateSheetPermission(id, data),
  deleteGrant: (id) => entryActions.deleteSheetPermission(id),
  transferOwnership: (sheetId, ownerUserId) => entryActions.updateSheet(sheetId, { ownerUserId }),
  searchShareableUsers: (sheetId, search, headers) =>
    api.getSheetShareableUsers(sheetId, search, headers),
  handleShareableUsersFetch: (items) => entryActions.handleSheetShareableUsersFetch(items),

  labels: {
    title: 'common.sheetPermissions',
    confirmTransfer: 'common.areYouSureYouWantToTransferSheetOwnership',
    confirmRemove: 'common.areYouSureYouWantToRemoveAccessToSheet',
    leaveTitle: 'common.leaveSheet',
    leaveContent: 'common.areYouSureYouWantToLeaveSheet',
    leaveButton: 'action.leaveSheet',
    inherited: 'common.sharedWith',
  },
};

const SheetPermissionsStep = React.memo(({ sheetId, onClose }) => (
  <ObjectPermissionsStep objectId={sheetId} adapter={sheetAdapter} onClose={onClose} />
));

SheetPermissionsStep.propTypes = {
  sheetId: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default SheetPermissionsStep;
