/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import { useSelector } from 'react-redux';
import { Loader } from 'semantic-ui-react';

import selectors from '../../../selectors';
import Paths from '../../../constants/Paths';
import GhostError from '../../common/GhostError';
import PagesHome from '../PagesHome';
import PageView from '../PageView';

import styles from './Pages.module.scss';

const Pages = React.memo(() => {
  const pathsMatch = useSelector(selectors.selectPathsMatch);
  const { pageId } = useSelector(selectors.selectPath);
  const isFetched = useSelector(selectors.selectIsPagesFetched);

  if (!isFetched) {
    return (
      <div className={styles.loaderWrapper}>
        <Loader active size="big" />
      </div>
    );
  }

  if (pathsMatch.pattern.path === Paths.PAGE) {
    if (!pageId) {
      return (
        <div className={styles.errorWrapper}>
          <GhostError message="common.pageNotFound" />
        </div>
      );
    }

    return <PageView id={pageId} />;
  }

  return <PagesHome />;
});

export default Pages;
