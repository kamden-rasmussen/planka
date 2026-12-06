/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon, Loader } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import NameField from '../../cards/CardModal/NameField';
import PagePermissionsStep from '../../page-permissions/PagePermissionsStep';
import PageEditor from '../PageEditor';

import '@diplodoc/cut-extension/runtime/styles.css'; // eslint-disable-line import/no-unresolved
import styles from './PageContent.module.scss';

const PageContent = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectPermissions = useMemo(() => selectors.makeSelectCurrentUserPermissionsForPage(), []);

  const page = useSelector((state) => selectPageById(state, id));
  const permissions = useSelector((state) => selectPermissions(state, id));

  const { canWrite: canEdit, canManage } = permissions;

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [cutsTotal, setCutsTotal] = useState(0);

  const editorRef = useRef(null);

  const isFetching = !!page && !!page.isFetching;
  const isPersisted = !!page && page.isPersisted;

  const handleNameUpdate = useCallback(
    (name) => {
      dispatch(
        entryActions.updatePage(id, {
          name,
        }),
      );
    },
    [id, dispatch],
  );

  const handleExpandAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(true);
  }, []);

  const handleCollapseAllClick = useCallback(() => {
    editorRef.current.setAllCutsOpen(false);
  }, []);

  useEffect(() => {
    setCutsTotal(0);
  }, [id]);

  const PermissionsPopup = usePopup(PagePermissionsStep, {
    position: 'bottom right',
  });

  if (!page) {
    return null;
  }

  if (isFetching || !isPersisted) {
    return (
      <div className={styles.loaderWrapper}>
        <Loader active inverted size="large" />
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <div className={styles.title}>
          {canEdit ? (
            <NameField defaultValue={page.name} size="large" onUpdate={handleNameUpdate} />
          ) : (
            <h1 className={styles.titleText}>{page.name}</h1>
          )}
        </div>
        <div className={styles.toolbar}>
          {cutsTotal > 0 && (
            <>
              <Button size="small" className={styles.toolbarButton} onClick={handleExpandAllClick}>
                <Icon name="angle double down" />
                {t('action.expandAll')}
              </Button>
              <Button
                size="small"
                className={styles.toolbarButton}
                onClick={handleCollapseAllClick}
              >
                <Icon name="angle double up" />
                {t('action.collapseAll')}
              </Button>
            </>
          )}
          {canManage && (
            <PermissionsPopup pageId={id}>
              <Button size="small" className={styles.toolbarButton}>
                <Icon name="users" />
                {t('action.share')}
              </Button>
            </PermissionsPopup>
          )}
        </div>
      </div>
      <div className={styles.body}>
        <PageEditor
          ref={editorRef}
          pageId={id}
          content={page.content}
          canWrite={canEdit}
          onCutsChange={setCutsTotal}
        />
      </div>
    </div>
  );
});

PageContent.propTypes = {
  id: PropTypes.string.isRequired,
};

export default PageContent;
