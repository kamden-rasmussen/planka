/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Pure helpers over the flat list of comments of a page (top-level comments and their replies).

export const PageCommentStatuses = {
  OPEN: 'open',
  RESOLVED: 'resolved',
  APPLIED: 'applied',
  REJECTED: 'rejected',
};

export const isSuggestion = (comment) => typeof comment.suggestedText === 'string';

// A thread that is still waiting for an answer: shown on the page and in the default list
export const isOpenThread = (comment) => comment.status === PageCommentStatuses.OPEN;

// Ids are numeric strings that grow with time
const compareIds = (a, b) => (a.length === b.length ? a.localeCompare(b) : a.length - b.length);

// Inserts or replaces by id, keeping the order of creation
export const upsertComment = (comments, comment) => {
  const index = comments.findIndex(({ id }) => id === comment.id);

  if (index === -1) {
    return [...comments, comment].sort((a, b) => compareIds(a.id, b.id));
  }

  const nextComments = [...comments];
  nextComments[index] = { ...nextComments[index], ...comment };

  return nextComments;
};

export const removeComments = (comments, ids) => comments.filter(({ id }) => !ids.includes(id));

// Top-level comments, each with its `replies`, in page order of creation
export const buildThreads = (comments) => {
  const repliesByParentId = {};

  comments.forEach((comment) => {
    if (comment.parentId) {
      (repliesByParentId[comment.parentId] || (repliesByParentId[comment.parentId] = [])).push(
        comment,
      );
    }
  });

  return comments
    .filter((comment) => !comment.parentId)
    .map((comment) => ({
      ...comment,
      replies: repliesByParentId[comment.id] || [],
    }));
};
