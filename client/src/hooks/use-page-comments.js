/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useStore } from 'react-redux';

import api from '../api';
import socket from '../api/socket';
import selectors from '../selectors';
import { getAuthHeaders } from '../embed/credential';
import { buildThreads, removeComments, upsertComment } from '../utils/page-comments';

/*
 * The comments of a page, kept live from the socket events of the page (pageCommentCreate,
 * pageCommentUpdate and pageCommentDelete go to everyone who can read the page). Comments are
 * local to the page view, so they do not live in the redux store.
 */
export default (pageId) => {
  const store = useStore();

  const [comments, setComments] = useState([]);
  const [fetchedUsersById, setUsersById] = useState({});
  const [isFetched, setIsFetched] = useState(false);

  // The server sends the other users along with the comments, not the current one
  const currentUser = useSelector(selectors.selectCurrentUser);

  const usersById = useMemo(
    () => ({ ...fetchedUsersById, [currentUser.id]: currentUser }),
    [fetchedUsersById, currentUser],
  );

  const pageIdRef = useRef(pageId);
  pageIdRef.current = pageId;

  const getHeaders = useCallback(
    () => getAuthHeaders(selectors.selectAccessToken(store.getState())),
    [store],
  );

  const addUsers = useCallback((users) => {
    if (users && users.length > 0) {
      setUsersById((prevUsersById) => ({
        ...prevUsersById,
        ...Object.fromEntries(users.map((user) => [user.id, user])),
      }));
    }
  }, []);

  const fetchComments = useCallback(async () => {
    try {
      const { items, included } = await api.getPageComments(pageId, getHeaders());

      if (pageIdRef.current === pageId) {
        setComments(items);
        addUsers(included.users);
        setIsFetched(true);
      }
    } catch {
      /* empty: the panel stays empty, a reconnect fetches again */
    }
  }, [pageId, getHeaders, addUsers]);

  useEffect(() => {
    setComments([]);
    setIsFetched(false);
    fetchComments();

    const handleCreateOrUpdate = ({ item, included }) => {
      if (item.pageId === pageId) {
        addUsers(included && included.users);
        setComments((prevComments) => upsertComment(prevComments, item));
      }
    };

    const handleDelete = ({ item, replyIds = [] }) => {
      if (item.pageId === pageId) {
        setComments((prevComments) => removeComments(prevComments, [item.id, ...replyIds]));
      }
    };

    socket.on('pageCommentCreate', handleCreateOrUpdate);
    socket.on('pageCommentUpdate', handleCreateOrUpdate);
    socket.on('pageCommentDelete', handleDelete);
    socket.on('reconnect', fetchComments);

    return () => {
      socket.off('pageCommentCreate', handleCreateOrUpdate);
      socket.off('pageCommentUpdate', handleCreateOrUpdate);
      socket.off('pageCommentDelete', handleDelete);
      socket.off('reconnect', fetchComments);
    };
  }, [pageId, fetchComments, addUsers]);

  const createComment = useCallback(
    async (data) => {
      const { item } = await api.createPageComment(pageId, data, getHeaders());

      setComments((prevComments) => upsertComment(prevComments, item));

      return item;
    },
    [pageId, getHeaders],
  );

  const updateComment = useCallback(
    async (id, data) => {
      const { item } = await api.updatePageComment(id, data, getHeaders());

      setComments((prevComments) => upsertComment(prevComments, item));

      return item;
    },
    [getHeaders],
  );

  const deleteComment = useCallback(
    async (id) => {
      const { item } = await api.deletePageComment(id, getHeaders());

      setComments((prevComments) =>
        removeComments(
          prevComments.filter((comment) => comment.parentId !== item.id),
          [item.id],
        ),
      );
    },
    [getHeaders],
  );

  const threads = useMemo(() => buildThreads(comments), [comments]);

  return {
    comments,
    threads,
    usersById,
    isFetched,
    createComment,
    updateComment,
    deleteComment,
  };
};
