/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Button, Icon, Loader } from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import selectors from '../../../selectors';
import entryActions from '../../../entry-actions';
import {
  CUT_SELECTOR,
  applyCutState,
  collectCutState,
  getCutElements,
  readCutState,
  setAllCutsOpen,
  writeCutState,
} from '../../../utils/page-cut-state';
import { PageMembershipRoles } from '../../../constants/Enums';
import Markdown from '../../common/Markdown';
import EditMarkdown from '../../common/EditMarkdown';
import NameField from '../../cards/CardModal/NameField';
import PageMembershipsStep from '../../page-memberships/PageMembershipsStep';

import '@diplodoc/cut-extension/runtime/styles.css'; // eslint-disable-line import/no-unresolved
import styles from './PageContent.module.scss';

const PageContent = React.memo(({ id }) => {
  const selectPageById = useMemo(() => selectors.makeSelectPageById(), []);
  const selectUserById = useMemo(() => selectors.makeSelectUserById(), []);
  const selectRole = useMemo(() => selectors.makeSelectCurrentUserRoleForPage(), []);
  const selectIsManager = useMemo(() => selectors.makeSelectIsCurrentUserManagerForPage(), []);

  const page = useSelector((state) => selectPageById(state, id));
  const role = useSelector((state) => selectRole(state, id));
  const isManager = useSelector((state) => selectIsManager(state, id));
  const currentUserId = useSelector(selectors.selectCurrentUserId);

  const updatedByUser = useSelector(
    (state) => page && page.updatedById && selectUserById(state, page.updatedById),
  );

  const canEdit = role === PageMembershipRoles.EDITOR;

  const dispatch = useDispatch();
  const [t] = useTranslation();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const [baseContent, setBaseContent] = useState(null);
  const [cutsTotal, setCutsTotal] = useState(0);

  const contentRef = useRef(null);
  const noticeRef = useRef(null);

  const content = page ? page.content || '' : '';
  const isFetching = !!page && !!page.isFetching;

  // Someone else changed the content while we were editing it.
  const isChangedElsewhere =
    isEditing &&
    !!page &&
    (page.content || null) !== baseContent &&
    page.updatedById !== currentUserId;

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

  const handleContentUpdate = useCallback(
    (nextContent) => {
      dispatch(
        entryActions.updatePage(id, {
          content: nextContent,
        }),
      );
    },
    [id, dispatch],
  );

  const handleEditClick = useCallback(() => {
    setBaseContent(page.content || null);
    setIsEditing(true);
  }, [page]);

  const handleEditClose = useCallback((nextDraft) => {
    setDraft(nextDraft);
    setIsEditing(false);
  }, []);

  const handleReloadClick = useCallback(() => {
    setBaseContent(page.content || null);
    setDraft(null);
    setEditorKey((prevEditorKey) => prevEditorKey + 1);
  }, [page]);

  const handleKeepEditingClick = useCallback(() => {
    setBaseContent(page.content || null);
  }, [page]);

  const handleExpandAllClick = useCallback(() => {
    writeCutState(id, setAllCutsOpen(contentRef.current, true));
  }, [id]);

  const handleCollapseAllClick = useCallback(() => {
    writeCutState(id, setAllCutsOpen(contentRef.current, false));
  }, [id]);

  // Restore remembered cut toggles whenever the rendered markdown is (re)created.
  useLayoutEffect(() => {
    if (isEditing || !contentRef.current) {
      setCutsTotal(0);
      return;
    }

    applyCutState(contentRef.current, readCutState(id));
    setCutsTotal(getCutElements(contentRef.current).length);
  }, [id, content, isEditing, isFetching]);

  // <details> toggles natively on summary click; "toggle" does not bubble, so listen in capture.
  useEffect(() => {
    const element = contentRef.current;

    if (isEditing || !element) {
      return undefined;
    }

    const handleToggle = (event) => {
      if (event.target.matches && event.target.matches(CUT_SELECTOR)) {
        writeCutState(id, collectCutState(element));
      }
    };

    element.addEventListener('toggle', handleToggle, true);

    return () => {
      element.removeEventListener('toggle', handleToggle, true);
    };
  }, [id, content, isEditing, isFetching]);

  useEffect(() => {
    setIsEditing(false);
    setDraft(null);
  }, [id]);

  const MembersPopup = usePopup(PageMembershipsStep, {
    position: 'bottom right',
  });

  if (!page) {
    return null;
  }

  if (isFetching) {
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
          {canEdit && !isEditing && content && (
            <Button size="small" className={styles.toolbarButton} onClick={handleEditClick}>
              <Icon name="pencil" />
              {t('action.edit')}
            </Button>
          )}
          {isManager && (
            <MembersPopup pageId={id}>
              <Button size="small" className={styles.toolbarButton}>
                <Icon name="users" />
                {t('common.members')}
              </Button>
            </MembersPopup>
          )}
        </div>
      </div>
      {isChangedElsewhere && (
        <div ref={noticeRef} className={styles.notice} role="status">
          <Icon name="info circle" />
          <span className={styles.noticeText}>
            {updatedByUser
              ? t('common.editedByUser', {
                  user: updatedByUser.name,
                })
              : t('common.editedBySomeoneElse')}
          </span>
          <Button size="mini" primary content={t('action.reload')} onClick={handleReloadClick} />
          <Button size="mini" content={t('action.keepEditing')} onClick={handleKeepEditingClick} />
        </div>
      )}
      <div className={styles.body}>
        {isEditing && (
          <EditMarkdown
            key={editorKey}
            defaultValue={page.content}
            draftValue={draft}
            ignoredRef={noticeRef}
            onUpdate={handleContentUpdate}
            onClose={handleEditClose}
          />
        )}
        {!isEditing &&
          (content ? (
            <div ref={contentRef} className={styles.content}>
              <Markdown>{content}</Markdown>
            </div>
          ) : (
            <div className={styles.empty}>
              {canEdit ? (
                <button type="button" className={styles.addContentButton} onClick={handleEditClick}>
                  <Icon name="align left" />
                  {t('action.addContent')}
                </button>
              ) : (
                t('common.pageContentIsEmpty')
              )}
            </div>
          ))}
        {!isEditing && draft && canEdit && (
          <div className={styles.draft}>
            {t('common.unsavedChanges')}
            <Button size="mini" content={t('action.edit')} onClick={handleEditClick} />
          </div>
        )}
      </div>
    </div>
  );
});

PageContent.propTypes = {
  id: PropTypes.string.isRequired,
};

export default PageContent;
