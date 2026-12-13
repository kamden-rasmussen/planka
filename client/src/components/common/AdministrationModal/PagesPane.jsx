/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Checkbox, Dropdown, Tab } from 'semantic-ui-react';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';

import styles from './PagesPane.module.scss';

const IDLE_MINUTES = [15, 30, 45, 60];

const PagesPane = React.memo(() => {
  const config = useSelector(selectors.selectConfig);

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const handleChange = useCallback(
    (_, { checked }) => {
      dispatch(
        entryActions.updateConfig({
          boardMembersCanReadPages: checked,
        }),
      );
    },
    [dispatch],
  );

  const handleIdleMinutesChange = useCallback(
    (_, { value }) => {
      dispatch(
        entryActions.updateConfig({
          editNotificationIdleMinutes: value,
        }),
      );
    },
    [dispatch],
  );

  return (
    <Tab.Pane attached={false} className={styles.wrapper}>
      <Checkbox
        toggle
        checked={!!config.boardMembersCanReadPages}
        label={t('common.boardMembersCanReadPages')}
        onChange={handleChange}
      />
      <div className={styles.text}>{t('common.boardMembersCanReadPagesDescription')}</div>
      <div className={styles.field}>
        <label htmlFor="edit-notification-idle-minutes" className={styles.label}>
          {t('common.editNotificationIdleMinutes')}
        </label>
        <Dropdown
          selection
          id="edit-notification-idle-minutes"
          options={IDLE_MINUTES.map((minutes) => ({
            key: minutes,
            value: minutes,
            text: t('common.minutesCount', {
              count: minutes,
            }),
          }))}
          value={config.editNotificationIdleMinutes || IDLE_MINUTES[0]}
          onChange={handleIdleMinutesChange}
        />
        <div className={styles.text}>{t('common.editNotificationIdleMinutesDescription')}</div>
      </div>
    </Tab.Pane>
  );
});

export default PagesPane;
