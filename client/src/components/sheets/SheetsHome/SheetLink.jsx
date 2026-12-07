/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';

import styles from './SheetLink.module.scss';

const SheetLink = React.memo(({ id }) => {
  const selectSheetById = useMemo(() => selectors.makeSelectSheetById(), []);

  const sheet = useSelector((state) => selectSheetById(state, id));

  const [t, i18n] = useTranslation();

  if (!sheet) {
    return null;
  }

  const editedAt = sheet.updatedAt || sheet.createdAt;

  const meta = editedAt
    ? t('common.editedOn', {
        date: new Date(editedAt).toLocaleDateString(i18n.language, {
          month: 'short',
          day: 'numeric',
        }),
      })
    : null;

  const contentNode = (
    <>
      <div className={styles.name}>{sheet.name || t('common.untitledSheet')}</div>
      {meta && <div className={styles.meta}>{meta}</div>}
    </>
  );

  if (!sheet.isPersisted) {
    return <span className={styles.link}>{contentNode}</span>;
  }

  return (
    <Link to={Paths.SHEET.replace(':id', id)} title={sheet.name} className={styles.link}>
      {contentNode}
    </Link>
  );
});

SheetLink.propTypes = {
  id: PropTypes.string.isRequired,
};

export default SheetLink;
