/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Input, Popup } from '../../../lib/custom-ui';

import selectors from '../../../selectors';
import { useField, useNestedRef } from '../../../hooks';
import User from '../../board-memberships/BoardMemberships/AddStep/User';

import styles from './AddStep.module.scss';

// Picks a user (used to grant access and to transfer the ownership).
const AddStep = React.memo(({ title, excludedUserIds, activeUserIds, onSelect, onBack }) => {
  const users = useSelector(selectors.selectActiveUsers);

  const [t] = useTranslation();
  const [search, handleSearchChange] = useField('');
  const cleanSearch = useMemo(() => search.trim().toLowerCase(), [search]);

  const filteredUsers = useMemo(
    () =>
      users.filter(
        (user) =>
          !excludedUserIds.includes(user.id) &&
          (user.name.toLowerCase().includes(cleanSearch) ||
            (user.username && user.username.includes(cleanSearch))),
      ),
    [users, excludedUserIds, cleanSearch],
  );

  const [searchFieldRef, handleSearchFieldRef] = useNestedRef('inputRef');

  const handleUserSelect = useCallback(
    (userId) => {
      onSelect(userId);
    },
    [onSelect],
  );

  useEffect(() => {
    if (searchFieldRef.current) {
      searchFieldRef.current.focus({
        preventScroll: true,
      });
    }
  }, [searchFieldRef]);

  return (
    <>
      <Popup.Header onBack={onBack}>
        {t(title, {
          context: 'title',
        })}
      </Popup.Header>
      <Popup.Content>
        <Input
          fluid
          ref={handleSearchFieldRef}
          value={search}
          placeholder={t('common.searchUsers')}
          maxLength={128}
          icon="search"
          onChange={handleSearchChange}
        />
        {filteredUsers.length > 0 && (
          <div className={styles.users}>
            {filteredUsers.map((user) => (
              <User
                key={user.id}
                id={user.id}
                isActive={activeUserIds.includes(user.id)}
                onSelect={handleUserSelect}
              />
            ))}
          </div>
        )}
      </Popup.Content>
    </>
  );
});

AddStep.propTypes = {
  title: PropTypes.string,
  excludedUserIds: PropTypes.arrayOf(PropTypes.string),
  activeUserIds: PropTypes.arrayOf(PropTypes.string),
  onSelect: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
};

AddStep.defaultProps = {
  title: 'common.addMember',
  excludedUserIds: [],
  activeUserIds: [],
};

export default AddStep;
