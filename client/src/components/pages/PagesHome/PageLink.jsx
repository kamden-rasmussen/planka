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

import styles from './PageLink.module.scss';

const PageLink = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);

  const page = useSelector((state) => selectPageById(state, id));

  const [t, i18n] = useTranslation();

  if (!page) {
    return null;
  }

  const editedAt = page.updatedAt || page.createdAt;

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
      <div className={styles.name}>{page.name || t('common.untitledPage')}</div>
      {meta && <div className={styles.meta}>{meta}</div>}
    </>
  );

  if (!page.isPersisted) {
    return <span className={styles.link}>{contentNode}</span>;
  }

  return (
    <Link to={Paths.PAGE.replace(':id', id)} title={page.name} className={styles.link}>
      {contentNode}
    </Link>
  );
});

PageLink.propTypes = {
  id: PropTypes.string.isRequired,
};

export default PageLink;
