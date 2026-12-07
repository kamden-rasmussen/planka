/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Checkbox, Tab } from 'semantic-ui-react';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';

import styles from './PagesPane.module.scss';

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

  return (
    <Tab.Pane attached={false} className={styles.wrapper}>
      <Checkbox
        toggle
        checked={!!config.boardMembersCanReadPages}
        label={t('common.boardMembersCanReadPages')}
        onChange={handleChange}
      />
      <div className={styles.text}>{t('common.boardMembersCanReadPagesDescription')}</div>
    </Tab.Pane>
  );
});

export default PagesPane;
