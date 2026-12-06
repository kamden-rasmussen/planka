/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Checkbox } from 'semantic-ui-react';

import styles from './RightsCheckboxes.module.scss';

const RIGHTS = [
  ['canRead', 'common.pageRightRead'],
  ['canWrite', 'common.pageRightWrite'],
  ['canDelete', 'common.pageRightDelete'],
  ['isAdmin', 'common.pageRightAdmin'],
];

const RightsCheckboxes = React.memo(({ rights, disabled, onChange }) => {
  const [t] = useTranslation();

  return (
    <span className={styles.wrapper}>
      {RIGHTS.map(([key, label]) => (
        <Checkbox
          key={key}
          label={t(label)}
          checked={!!rights[key]}
          disabled={disabled}
          className={styles.checkbox}
          onChange={(_, { checked }) => onChange(key, checked)}
        />
      ))}
    </span>
  );
});

RightsCheckboxes.propTypes = {
  rights: PropTypes.shape({
    canRead: PropTypes.bool,
    canWrite: PropTypes.bool,
    canDelete: PropTypes.bool,
    isAdmin: PropTypes.bool,
  }).isRequired,
  disabled: PropTypes.bool,
  onChange: PropTypes.func,
};

RightsCheckboxes.defaultProps = {
  disabled: false,
  onChange: () => {},
};

export default RightsCheckboxes;
