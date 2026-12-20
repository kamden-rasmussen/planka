/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import { isOpenThread } from '../../../utils/page-comments';
import Composer from './Composer';
import Thread from './Thread';

import styles from './PageComments.module.scss';

const Filters = {
  OPEN: 'open',
  RESOLVED: 'resolved',
};

/*
 * The comments of a page, in a panel beside it (like the comments of a Google Doc): a thread per
 * commented text, with its replies. Commenters add comments and suggested changes; editors and
 * above also resolve threads and apply or reject suggestions.
 */
const PageComments = React.memo(
  ({
    threads,
    usersById,
    currentUserId,
    draft,
    activeId,
    canComment,
    canResolve,
    onActivate,
    onCreate,
    onDraftCancel,
    onReply,
    onStatusChange,
    onApply,
    onDelete,
    onClose,
  }) => {
    const [t] = useTranslation();
    const [filter, setFilter] = useState(Filters.OPEN);

    const activeRef = useRef(null);

    const visibleThreads = useMemo(
      () =>
        threads.filter((thread) =>
          filter === Filters.OPEN ? isOpenThread(thread) : !isOpenThread(thread),
        ),
      [threads, filter],
    );

    useEffect(() => {
      const thread = threads.find(({ id }) => id === activeId);

      if (thread) {
        setFilter(isOpenThread(thread) ? Filters.OPEN : Filters.RESOLVED);
      }
    }, [activeId, threads]);

    useEffect(() => {
      if (activeRef.current && activeRef.current.scrollIntoView) {
        activeRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }, [activeId]);

    return (
      <aside className={styles.panel} aria-label={t('common.comments')} data-testid="page-comments">
        <header className={styles.header}>
          <h2 className={styles.title}>{t('common.comments')}</h2>
          <div className={styles.filters}>
            {Object.values(Filters).map((value) => (
              <button
                key={value}
                type="button"
                className={classNames(styles.filter, filter === value && styles.filterActive)}
                onClick={() => setFilter(value)}
              >
                {value === Filters.OPEN ? t('common.openComments') : t('common.resolvedComments')}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={styles.close}
            title={t('common.hideComments')}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className={styles.list}>
          {draft && (
            <Composer
              autoFocus
              canSuggest
              quotedText={draft.quotedText}
              placeholder={t('common.commentPlaceholder')}
              onSubmit={onCreate}
              onCancel={onDraftCancel}
            />
          )}
          {visibleThreads.map((thread) => (
            <div key={thread.id} ref={thread.id === activeId ? activeRef : undefined}>
              <Thread
                thread={thread}
                usersById={usersById}
                currentUserId={currentUserId}
                canComment={canComment}
                canResolve={canResolve}
                isActive={thread.id === activeId}
                onActivate={onActivate}
                onReply={onReply}
                onStatusChange={onStatusChange}
                onApply={onApply}
                onDelete={onDelete}
              />
            </div>
          ))}
          {!draft && visibleThreads.length === 0 && (
            <p className={styles.empty}>
              {filter === Filters.RESOLVED
                ? t('common.noResolvedComments')
                : t(canComment ? 'common.noCommentsYet' : 'common.noCommentsYetReadOnly')}
            </p>
          )}
        </div>
      </aside>
    );
  },
);

PageComments.propTypes = {
  threads: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  usersById: PropTypes.objectOf(PropTypes.shape({ name: PropTypes.string })).isRequired,
  currentUserId: PropTypes.string.isRequired,
  draft: PropTypes.shape({ quotedText: PropTypes.string }),
  activeId: PropTypes.string,
  canComment: PropTypes.bool.isRequired,
  canResolve: PropTypes.bool.isRequired,
  onActivate: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired,
  onDraftCancel: PropTypes.func.isRequired,
  onReply: PropTypes.func.isRequired,
  onStatusChange: PropTypes.func.isRequired,
  onApply: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

PageComments.defaultProps = {
  draft: null,
  activeId: null,
};

export default PageComments;
