/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useContext, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';

import PageCollabProvider from '../../../utils/page-collab-provider';
import PageChromeContext from '../PageChromeContext';

import styles from './Presence.module.scss';

// Time local edits stay "Saving" (the provider sends them shortly after they are made)
const SAVING_DURATION = 1500;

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

/*
 * Presence avatars of the users on the page; they are shown in the top bar of the page. Also
 * tells the top bar whether there are local edits in flight ("Saving") or not ("Saved").
 */
const Presence = React.memo(({ awareness }) => {
  const { presenceNode, onSaveStateChange } = useContext(PageChromeContext);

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

  useEffect(() => {
    const { doc } = awareness;
    let timeout = null;

    const handleUpdate = (_, origin) => {
      if (origin instanceof PageCollabProvider) {
        return;
      }

      onSaveStateChange('saving');

      clearTimeout(timeout);
      timeout = setTimeout(() => {
        onSaveStateChange('saved');
      }, SAVING_DURATION);
    };

    doc.on('update', handleUpdate);

    return () => {
      doc.off('update', handleUpdate);
      clearTimeout(timeout);
      onSaveStateChange('saved');
    };
  }, [awareness, onSaveStateChange]);

  if (users.length === 0) {
    return null;
  }

  const node = (
    <div className={styles.presence} data-testid="page-presence">
      {users.map((user) => (
        <span
          key={user.id}
          title={user.name}
          className={styles.user}
          style={{
            background: user.color,
          }}
        >
          {getInitials(user.name || '?')}
        </span>
      ))}
    </div>
  );

  return presenceNode ? createPortal(node, presenceNode) : node;
});

Presence.propTypes = {
  awareness: PropTypes.object.isRequired, // eslint-disable-line react/forbid-prop-types
};

export default Presence;
