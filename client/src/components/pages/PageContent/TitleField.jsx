/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import styles from './TitleField.module.scss';

// The page title: large, bold and edited in place (a plain heading for readers)
const TitleField = React.memo(({ defaultValue, canEdit, onUpdate }) => {
  const [t] = useTranslation();
  const [value, setValue] = useState(defaultValue);

  const fieldRef = useRef(null);
  const isFocusedRef = useRef(false);

  const resize = useCallback(() => {
    const field = fieldRef.current;

    if (field) {
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight}px`;
    }
  }, []);

  // Names changed by someone else show up unless the title is being typed
  const [prevDefaultValue, setPrevDefaultValue] = useState(defaultValue);

  if (defaultValue !== prevDefaultValue) {
    setPrevDefaultValue(defaultValue);

    if (!isFocusedRef.current) {
      setValue(defaultValue);
    }
  }

  useLayoutEffect(() => {
    resize();
  }, [value, resize]);

  useLayoutEffect(() => {
    window.addEventListener('resize', resize);

    return () => {
      window.removeEventListener('resize', resize);
    };
  }, [resize]);

  const handleChange = useCallback((event) => {
    setValue(event.target.value.replace(/\n/g, ' '));
  }, []);

  const handleFocus = useCallback(() => {
    isFocusedRef.current = true;
  }, []);

  const handleBlur = useCallback(() => {
    isFocusedRef.current = false;

    const cleanValue = value.trim();

    if (!cleanValue) {
      setValue(defaultValue);
      return;
    }

    if (cleanValue !== defaultValue) {
      onUpdate(cleanValue);
    }

    setValue(cleanValue);
  }, [defaultValue, value, onUpdate]);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        fieldRef.current.blur();
      } else if (event.key === 'Escape') {
        setValue(defaultValue);
        // Blur once the reverted value is rendered, so that it is not saved
        setTimeout(() => {
          if (fieldRef.current) {
            fieldRef.current.blur();
          }
        });
      }
    },
    [defaultValue],
  );

  if (!canEdit) {
    return <h1 className={styles.heading}>{defaultValue}</h1>;
  }

  return (
    <textarea
      ref={fieldRef}
      rows={1}
      value={value}
      maxLength={1024}
      aria-label={t('common.title')}
      className={styles.field}
      data-testid="page-title"
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
});

TitleField.propTypes = {
  defaultValue: PropTypes.string.isRequired,
  canEdit: PropTypes.bool.isRequired,
  onUpdate: PropTypes.func.isRequired,
};

export default TitleField;
