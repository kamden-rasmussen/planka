/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import styles from './PageEditor.module.scss';

const getInitials = (name) =>
  name
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase();

// Unique users of the awareness states (several tabs of a user count once)
const getUsers = (awareness) => {
  const userById = new Map();

  awareness.getStates().forEach((state) => {
    if (state && state.user && state.user.id && !userById.has(state.user.id)) {
      userById.set(state.user.id, state.user);
    }
  });

  return [...userById.values()];
};

const Presence = React.memo(({ awareness }) => {
  const [users, setUsers] = useState(() => getUsers(awareness));

  useEffect(() => {
    const handleChange = () => {
      setUsers(getUsers(awareness));
    };

    awareness.on('change', handleChange);
    handleChange();

    return () => {
      awareness.off('change', handleChange);
    };
  }, [awareness]);

  if (users.length === 0) {
    return null;
  }

  return (
    <div className={styles.presence} data-testid="page-presence">
      {users.map((user) => (
        <span
          key={user.id}
          title={user.name}
          className={styles.presenceUser}
          style={{
            background: user.color,
          }}
        >
          {getInitials(user.name || '?')}
        </span>
      ))}
    </div>
  );
});

Presence.propTypes = {
  awareness: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
};

export default Presence;
