/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React, { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import { isSuggestion, PageCommentStatuses } from '../../../utils/page-comments';
import Composer from './Composer';

import styles from './PageComments.module.scss';

const Entry = React.memo(({ comment, author, canDelete, onDelete }) => {
  const [t] = useTranslation();

  return (
    <div className={styles.entry}>
      <div className={styles.entryHeader}>
        <span className={styles.author}>
          {author ? author.name : t('common.deletedUser_title')}
        </span>
        <time className={styles.time} dateTime={comment.createdAt}>
          {new Date(comment.createdAt).toLocaleString()}
        </time>
        {canDelete && (
          <button
            type="button"
            className={classNames(styles.link, styles.linkDanger)}
            onClick={() => onDelete(comment.id)}
          >
            {t('action.delete')}
          </button>
        )}
      </div>
      {comment.body && <p className={styles.body}>{comment.body}</p>}
    </div>
  );
});

Entry.propTypes = {
  comment: PropTypes.shape({
    id: PropTypes.string.isRequired,
    body: PropTypes.string,
    createdAt: PropTypes.string,
  }).isRequired,
  author: PropTypes.shape({ name: PropTypes.string }),
  canDelete: PropTypes.bool.isRequired,
  onDelete: PropTypes.func.isRequired,
};

Entry.defaultProps = {
  author: undefined,
};

const Thread = React.memo(
  ({
    thread,
    usersById,
    currentUserId,
    canComment,
    canResolve,
    isActive,
    onActivate,
    onReply,
    onStatusChange,
    onApply,
    onDelete,
  }) => {
    const [t] = useTranslation();
    const [isReplying, setIsReplying] = useState(false);

    const suggestion = isSuggestion(thread);
    const isOpen = thread.status === PageCommentStatuses.OPEN;

    const canDeleteEntry = (comment) =>
      canResolve || (canComment && comment.userId === currentUserId);

    const handleReply = useCallback(
      async (data) => {
        const result = await onReply(thread.id, data.body);

        if (result !== false) {
          setIsReplying(false);
        }

        return result;
      },
      [thread.id, onReply],
    );

    const statusLabel = {
      [PageCommentStatuses.RESOLVED]: t('common.resolved'),
      [PageCommentStatuses.APPLIED]: t('common.suggestionApplied'),
      [PageCommentStatuses.REJECTED]: t('common.suggestionRejected'),
    }[thread.status];

    return (
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div
        data-testid="page-comment-thread"
        className={classNames(styles.thread, isActive && styles.threadActive)}
        onClick={() => onActivate(thread.id)}
      >
        {thread.quotedText && (
          <blockquote className={styles.quote}>
            {suggestion ? (
              <>
                <del className={styles.removed}>{thread.quotedText}</del>
                {thread.suggestedText && <ins className={styles.added}>{thread.suggestedText}</ins>}
              </>
            ) : (
              thread.quotedText
            )}
          </blockquote>
        )}
        <Entry
          comment={thread}
          author={usersById[thread.userId]}
          canDelete={canDeleteEntry(thread)}
          onDelete={onDelete}
        />
        {thread.replies.map((reply) => (
          <Entry
            key={reply.id}
            comment={reply}
            author={usersById[reply.userId]}
            canDelete={canDeleteEntry(reply)}
            onDelete={onDelete}
          />
        ))}
        {statusLabel && <div className={styles.status}>{statusLabel}</div>}
        {isReplying && (
          <Composer
            autoFocus
            placeholder={t('common.replyPlaceholder')}
            onSubmit={handleReply}
            onCancel={() => setIsReplying(false)}
          />
        )}
        <div className={styles.threadActions}>
          {isOpen && canComment && !isReplying && (
            <button type="button" className={styles.link} onClick={() => setIsReplying(true)}>
              {t('common.reply')}
            </button>
          )}
          {canResolve && isOpen && suggestion && (
            <>
              <button type="button" className={styles.primary} onClick={() => onApply(thread)}>
                {t('common.apply')}
              </button>
              <button
                type="button"
                className={styles.link}
                onClick={() => onStatusChange(thread.id, PageCommentStatuses.REJECTED)}
              >
                {t('common.reject')}
              </button>
            </>
          )}
          {canResolve && isOpen && !suggestion && (
            <button
              type="button"
              className={styles.link}
              onClick={() => onStatusChange(thread.id, PageCommentStatuses.RESOLVED)}
            >
              {t('common.resolve')}
            </button>
          )}
          {canResolve && !isOpen && (
            <button
              type="button"
              className={styles.link}
              onClick={() => onStatusChange(thread.id, PageCommentStatuses.OPEN)}
            >
              {t('common.reopen')}
            </button>
          )}
        </div>
      </div>
    );
  },
);

Thread.propTypes = {
  thread: PropTypes.shape({
    id: PropTypes.string.isRequired,
    userId: PropTypes.string,
    quotedText: PropTypes.string,
    suggestedText: PropTypes.string,
    status: PropTypes.string.isRequired,
    replies: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  }).isRequired,
  usersById: PropTypes.objectOf(PropTypes.shape({ name: PropTypes.string })).isRequired,
  currentUserId: PropTypes.string.isRequired,
  canComment: PropTypes.bool.isRequired,
  canResolve: PropTypes.bool.isRequired,
  isActive: PropTypes.bool.isRequired,
  onActivate: PropTypes.func.isRequired,
  onReply: PropTypes.func.isRequired,
  onStatusChange: PropTypes.func.isRequired,
  onApply: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

export default Thread;
