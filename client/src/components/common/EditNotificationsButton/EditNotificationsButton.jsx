/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import selectors from '../../../selectors';
import api from '../../../api';
import AppTopBar from '../AppTopBar';

// The current user's switch for notifications of the edits of a page or sheet (a tab answers for
// its item). Hidden until the switch is known.
const EditNotificationsButton = React.memo(({ type, id }) => {
  const accessToken = useSelector(selectors.selectAccessToken);

  const [isSubscribed, setIsSubscribed] = useState(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const [t] = useTranslation();

  useEffect(() => {
    let isActive = true;

    setIsSubscribed(null);

    api
      .getEditSubscription(type, id, {
        Authorization: `Bearer ${accessToken}`,
      })
      .then(({ item }) => {
        if (isActive) {
          setIsSubscribed(item.isSubscribed);
        }
      })
      .catch(() => {
        /* empty */
      });

    return () => {
      isActive = false;
    };
  }, [type, id, accessToken]);

  const handleClick = useCallback(() => {
    const nextIsSubscribed = !isSubscribed;

    setIsSubscribed(nextIsSubscribed);
    setIsUpdating(true);

    api
      .updateEditSubscription(
        type,
        id,
        {
          isSubscribed: nextIsSubscribed,
        },
        {
          Authorization: `Bearer ${accessToken}`,
        },
      )
      .then(({ item }) => {
        setIsSubscribed(item.isSubscribed);
      })
      .catch(() => {
        setIsSubscribed(!nextIsSubscribed);
      })
      .finally(() => {
        setIsUpdating(false);
      });
  }, [type, id, accessToken, isSubscribed]);

  if (isSubscribed === null) {
    return null;
  }

  return (
    <AppTopBar.IconButton
      icon={isSubscribed ? 'bell' : 'bell slash outline'}
      label={
        isSubscribed
          ? t(`action.stopEditNotifications_${type}`)
          : t(`action.startEditNotifications_${type}`)
      }
      isActive={isSubscribed}
      aria-pressed={isSubscribed}
      disabled={isUpdating}
      data-testid="edit-notifications-button"
      onClick={handleClick}
    />
  );
});

EditNotificationsButton.propTypes = {
  type: PropTypes.oneOf(['page', 'sheet']).isRequired,
  id: PropTypes.string.isRequired,
};

export default EditNotificationsButton;
