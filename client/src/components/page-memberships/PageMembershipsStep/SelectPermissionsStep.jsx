/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button, Form, Icon, Menu } from 'semantic-ui-react';
import { Popup } from '../../../lib/custom-ui';

import { PageMembershipRoles } from '../../../constants/Enums';
import { PageMembershipRoleIcons } from '../../../constants/Icons';

import styles from './SelectPermissionsStep.module.scss';

const DESCRIPTION_BY_ROLE = {
  [PageMembershipRoles.EDITOR]: 'common.canEditPageAndSubpages',
  [PageMembershipRoles.VIEWER]: 'common.canOnlyViewPage',
};

const SelectPermissionsStep = React.memo(
  ({ defaultRole, title, buttonContent, onSelect, onBack, onClose }) => {
    const [t] = useTranslation();
    const [role, setRole] = useState(defaultRole || PageMembershipRoles.EDITOR);

    const handleSubmit = useCallback(() => {
      if (role !== defaultRole) {
        onSelect({
          role,
        });
      }

      onClose();
    }, [defaultRole, onSelect, onClose, role]);

    const handleSelectRoleClick = useCallback((_, { value }) => {
      setRole(value);
    }, []);

    return (
      <>
        <Popup.Header onBack={onBack}>
          {t(title, {
            context: 'title',
          })}
        </Popup.Header>
        <Popup.Content>
          <Form onSubmit={handleSubmit}>
            <Menu secondary vertical className={styles.menu}>
              {[PageMembershipRoles.EDITOR, PageMembershipRoles.VIEWER].map((value) => (
                <Menu.Item
                  key={value}
                  value={value}
                  active={value === role}
                  className={styles.menuItem}
                  onClick={handleSelectRoleClick}
                >
                  <Icon name={PageMembershipRoleIcons[value]} className={styles.menuItemIcon} />
                  <div className={styles.menuItemTitle}>{t(`common.${value}`)}</div>
                  <p className={styles.menuItemDescription}>{t(DESCRIPTION_BY_ROLE[value])}</p>
                </Menu.Item>
              ))}
            </Menu>
            <Button positive content={t(buttonContent)} />
          </Form>
        </Popup.Content>
      </>
    );
  },
);

SelectPermissionsStep.propTypes = {
  defaultRole: PropTypes.string,
  title: PropTypes.string,
  buttonContent: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  onBack: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

SelectPermissionsStep.defaultProps = {
  defaultRole: undefined,
  title: 'common.selectPermissions',
  buttonContent: 'action.selectPermissions',
};

export default SelectPermissionsStep;
