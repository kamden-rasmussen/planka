/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// The actions reading and setting the current user's edit notification switch of a page or sheet
// (`GET` / `PUT /api/{pages,sheets}/:id/edit-subscription`). A tab answers for its item.

const editNotifications = require('./edit-notifications');
const { idInput } = require('./inputs');

const NOT_FOUND = {
  [editNotifications.ItemTypes.PAGE]: {
    pageNotFound: 'Page not found',
  },
  [editNotifications.ItemTypes.SHEET]: {
    sheetNotFound: 'Sheet not found',
  },
};

// The item (not a tab) of `id` when the user can read it, else throws the not found error
const getReadableItem = async (type, id, user) => {
  const isPage = type === editNotifications.ItemTypes.PAGE;
  const record = isPage ? await Page.qm.getOneById(id) : await Sheet.qm.getOneById(id);
  const item = await editNotifications.getOwnerItem(type, record);

  if (!item) {
    throw NOT_FOUND[type];
  }

  const { canRead } = isPage
    ? await sails.helpers.pages.getPermissions.with({
        user,
        page: item,
      })
    : await sails.helpers.sheets.getPermissions.with({
        user,
        sheet: item,
      });

  if (!canRead) {
    throw NOT_FOUND[type]; // Forbidden
  }

  return item;
};

const present = (type, item, isSubscribed) => ({
  item: {
    [`${type}Id`]: item.id,
    isSubscribed,
  },
});

const makeShowAction = (type) => ({
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
  },

  exits: {
    [Object.keys(NOT_FOUND[type])[0]]: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;
    const item = await getReadableItem(type, inputs.id, currentUser);

    return present(type, item, await editNotifications.isSubscribed(type, item, currentUser.id));
  },
});

const makeUpdateAction = (type) => ({
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    isSubscribed: {
      type: 'boolean',
      required: true,
    },
  },

  exits: {
    [Object.keys(NOT_FOUND[type])[0]]: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;
    const item = await getReadableItem(type, inputs.id, currentUser);

    await editNotifications.setSubscribed(type, item, currentUser.id, inputs.isSubscribed);

    return present(type, item, inputs.isSubscribed);
  },
});

module.exports = {
  makeShowAction,
  makeUpdateAction,
};
