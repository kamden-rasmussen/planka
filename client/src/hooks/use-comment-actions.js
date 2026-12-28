/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { useCallback } from 'react';

import { PageCommentStatuses } from '../utils/page-comments';

/*
 * What the comments panel does with the comments, shared by the page view and the embedded page.
 * `editorRef` holds the page editor. The create and reply handlers resolve to false when the
 * request failed, so the writer keeps their text.
 */
export default ({
  editorRef,
  draft,
  createComment,
  updateComment,
  deleteComment,
  onCreated,
  onSuggestionStale,
}) => {
  const handleCreate = useCallback(
    async (data) => {
      try {
        const comment = await createComment({
          ...data,
          quotedText: draft.quotedText,
          anchor: draft.anchor,
        });

        onCreated(comment);
      } catch {
        return false;
      }

      return true;
    },
    [draft, createComment, onCreated],
  );

  const handleReply = useCallback(
    async (parentId, body) => {
      try {
        await createComment({ parentId, body });
      } catch {
        return false;
      }

      return true;
    },
    [createComment],
  );

  const handleStatusChange = useCallback(
    async (commentId, status) => {
      try {
        await updateComment(commentId, { status });
      } catch {
        /* empty: the thread keeps its status */
      }
    },
    [updateComment],
  );

  const handleApply = useCallback(
    async (thread) => {
      const result = editorRef.current ? editorRef.current.applySuggestion(thread) : 'missing';

      if (result !== 'ok') {
        onSuggestionStale();
        return;
      }

      await handleStatusChange(thread.id, PageCommentStatuses.APPLIED);
    },
    [editorRef, onSuggestionStale, handleStatusChange],
  );

  const handleDelete = useCallback(
    async (commentId) => {
      try {
        await deleteComment(commentId);
      } catch {
        /* empty: the comment stays */
      }
    },
    [deleteComment],
  );

  return {
    handleCreate,
    handleReply,
    handleStatusChange,
    handleApply,
    handleDelete,
  };
};
