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
import SheetsHome from '../SheetsHome';
import SheetView from '../SheetView';

import styles from './Sheets.module.scss';

const Sheets = React.memo(() => {
  const pathsMatch = useSelector(selectors.selectPathsMatch);
  const { sheetId } = useSelector(selectors.selectPath);
  const isFetched = useSelector(selectors.selectIsSheetsFetched);

  if (!isFetched) {
    return (
      <div className={styles.loaderWrapper}>
        <Loader active size="big" />
      </div>
    );
  }

  if (pathsMatch.pattern.path === Paths.SHEET) {
    if (!sheetId) {
      return (
        <div className={styles.errorWrapper}>
          <GhostError message="common.sheetNotFound" />
        </div>
      );
    }

    return <SheetView id={sheetId} />;
  }

  return <SheetsHome />;
});

export default Sheets;
