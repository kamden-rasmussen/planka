/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button, Form } from 'semantic-ui-react';
import { Input, Popup } from '../../../lib/custom-ui';

import { useForm, useNestedRef } from '../../../hooks';

import styles from './PageNameStep.module.scss';

// Used both to name a new page and to rename an existing one.
const PageNameStep = React.memo(
  ({ title, buttonContent, defaultValue, onSubmit, onBack, onClose }) => {
    const [t] = useTranslation();

    const [data, handleFieldChange] = useForm({
      name: defaultValue,
    });

    const [nameFieldRef, handleNameFieldRef] = useNestedRef('inputRef');

    const handleSubmit = useCallback(() => {
      const cleanName = data.name.trim();

      if (!cleanName) {
        nameFieldRef.current.select();
        return;
      }

      if (cleanName !== defaultValue) {
        onSubmit(cleanName);
      }

      onClose();
    }, [defaultValue, onSubmit, onClose, data, nameFieldRef]);

    useEffect(() => {
      nameFieldRef.current.select();
    }, [nameFieldRef]);

    return (
      <>
        <Popup.Header onBack={onBack}>
          {t(title, {
            context: 'title',
          })}
        </Popup.Header>
        <Popup.Content>
          <Form onSubmit={handleSubmit}>
            <div className={styles.text}>{t('common.title')}</div>
            <Input
              fluid
              ref={handleNameFieldRef}
              name="name"
              value={data.name}
              maxLength={1024}
              className={styles.field}
              onChange={handleFieldChange}
            />
            <Button positive content={t(buttonContent)} />
          </Form>
        </Popup.Content>
      </>
    );
  },
);

PageNameStep.propTypes = {
  title: PropTypes.string.isRequired,
  buttonContent: PropTypes.string.isRequired,
  defaultValue: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onBack: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};

PageNameStep.defaultProps = {
  defaultValue: '',
  onBack: undefined,
};

export default PageNameStep;
