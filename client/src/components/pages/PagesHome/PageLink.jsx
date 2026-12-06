/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Icon } from 'semantic-ui-react';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';

import styles from './PageLink.module.scss';

const PageLink = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);

  const page = useSelector((state) => selectPageById(state, id));

  if (!page) {
    return null;
  }

  const contentNode = (
    <>
      <Icon name="file alternate outline" className={styles.icon} />
      <span className={styles.name}>{page.name}</span>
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
