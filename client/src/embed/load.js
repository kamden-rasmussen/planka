/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// What the embedded page needs to start: the current user, this page, the pages the user can read
// (tabs, permissions) and the projects and boards around them (permissions, /card and /board)

import actions from '../actions';
import api from '../api';
import i18n from '../i18n';
import selectors from '../selectors';
import { getAuthHeaders } from './credential';

const LOAD_TIMEOUT = 12000;

const withTimeout = (promise, timeout) =>
  new Promise((resolve, reject) => {
    // eslint-disable-next-line prefer-promise-reject-errors
    const timer = setTimeout(() => reject({ code: 'E_TIMEOUT' }), timeout);

    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const load = async (store, pageId) => {
  const headers = getAuthHeaders(selectors.selectAccessToken(store.getState()));

  // Over HTTP first: it fails at once without a connection, socket requests would only wait
  const { item: bootstrap } = await api.getBootstrap(headers);

  const [userBody, projectsBody, pagesBody, pageBody] = await Promise.all([
    api.getCurrentUser(true, headers),
    api.getProjects(headers),
    api.getPages(headers),
    api.getPage(pageId, headers),
  ]);

  const user = userBody.item;

  await i18n.changeLanguage(user.language);
  await i18n.loadCoreLocale();

  const { items: projects, included } = projectsBody;
  const { boards: pageBoards, boardMembers, users: pageUsers } = pagesBody.included;

  store.dispatch(actions.initializeCore.fetchBootstrap(bootstrap));

  store.dispatch(
    actions.initializeCore(
      undefined, // config
      user,
      undefined, // board
      undefined, // webhooks
      included.users,
      projects,
      included.projectManagers,
      included.backgroundImages,
      included.baseCustomFieldGroups,
      included.boards,
      included.boardMemberships,
      undefined, // labels
      undefined, // lists
      [], // cards
      undefined, // cardMemberships
      undefined, // cardLabels
      undefined, // taskLists
      undefined, // tasks
      undefined, // attachments
      undefined, // customFieldGroups
      included.customFields,
      undefined, // customFieldValues
      [], // notifications
      [], // notificationServices
    ),
  );

  store.dispatch(
    actions.fetchPages.success(
      pagesBody.items,
      pagesBody.included.pagePermissions,
      pagesBody.included.projects,
      pagesBody.included.projectManagers,
      pageUsers,
      pageBoards.map((board) => ({
        ...board,
        pageMemberUserIds: (boardMembers && boardMembers[board.id]) || [],
      })),
      pagesBody.included.boardMembersCanReadPages,
    ),
  );

  store.dispatch(
    actions.fetchPage.success(
      pageBody.item,
      pageBody.included.pagePermissions,
      pageBody.included.users,
    ),
  );
};

export default (store, pageId) => withTimeout(load(store, pageId), LOAD_TIMEOUT);
