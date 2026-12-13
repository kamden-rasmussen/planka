/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Edit notifications of pages and sheets ("items").
 *
 * - An edit (live co-editing or the REST API) opens or extends the editing session of its user on
 *   the item (`edit_session`, one per item and user). A tab counts as the item it belongs to.
 *   Edits are written at most once per WRITE_INTERVAL per item and user, not per keystroke.
 * - sweep() ends the sessions idle for the instance setting `editNotificationIdleMinutes` (15 to
 *   60 minutes) and sends one notification
 *   per session to each subscriber of the item who can read it, other than the editor.
 * - Subscribers: users with an enabled `item_subscription` row, and the owner unless they turned it
 *   off. An editor is subscribed on their first edit (unless they already have a row).
 */

const ItemTypes = {
  PAGE: 'page',
  SHEET: 'sheet',
};

const NotificationTypeByItemType = {
  [ItemTypes.PAGE]: 'editPage',
  [ItemTypes.SHEET]: 'editSheet',
};

const WRITE_INTERVAL = 60 * 1000;
const SWEEP_INTERVAL = 60 * 1000;

const lastWriteAtByKey = new Map(); // `${type}:${id}:${userId}` -> timestamp

const getModel = (type) => (type === ItemTypes.PAGE ? Page : Sheet);

const getItem = (type, id) => getModel(type).qm.getOneById(id);

// The item a record stands for: the item itself, or the item a tab belongs to
const getOwnerItem = async (type, record) => {
  if (record && record.isTab && record.parentId) {
    return getItem(type, record.parentId);
  }

  return record;
};

const getPermissions = (type, item, user) =>
  type === ItemTypes.PAGE
    ? sails.helpers.pages.getPermissions.with({
        user,
        page: item,
      })
    : sails.helpers.sheets.getPermissions.with({
        user,
        sheet: item,
      });

const recordEdit = async (type, id, userId) => {
  const record = await getItem(type, id);
  const item = await getOwnerItem(type, record);

  if (!item) {
    return;
  }

  await sails.sendNativeQuery(
    `
      INSERT INTO edit_session (item_type, item_id, user_id, started_at, last_edited_at)
      VALUES ($1, $2, $3, NOW(), NOW())
      ON CONFLICT (item_type, item_id, user_id) DO UPDATE SET last_edited_at = NOW()
    `,
    [type, item.id, userId],
  );

  // Past editors are subscribed by default
  await sails.sendNativeQuery(
    `
      INSERT INTO item_subscription (item_type, item_id, user_id, is_enabled, created_at)
      VALUES ($1, $2, $3, TRUE, NOW())
      ON CONFLICT DO NOTHING
    `,
    [type, item.id, userId],
  );
};

// Records an edit of a page or sheet (or one of its tabs) by a user. Never throws.
const trackEdit = (type, id, userId, { isForced = false } = {}) => {
  if (!userId) {
    return Promise.resolve();
  }

  const key = `${type}:${id}:${userId}`;
  const now = Date.now();

  if (!isForced && now - (lastWriteAtByKey.get(key) || 0) < WRITE_INTERVAL) {
    return Promise.resolve();
  }

  lastWriteAtByKey.set(key, now);

  return recordEdit(type, id, userId).catch((error) => {
    lastWriteAtByKey.delete(key);
    sails.log.error(`Could not track the edit of ${type} ${id}: ${error}`);
  });
};

// Whether the user gets edit notifications of the item (not a tab)
const isSubscribed = async (type, item, userId) => {
  const { rows } = await sails.sendNativeQuery(
    'SELECT is_enabled FROM item_subscription WHERE item_type = $1 AND item_id = $2 AND user_id = $3',
    [type, item.id, userId],
  );

  return rows.length > 0 ? rows[0].is_enabled : item.ownerUserId === userId;
};

const setSubscribed = (type, item, userId, isEnabled) =>
  sails.sendNativeQuery(
    `
      INSERT INTO item_subscription (item_type, item_id, user_id, is_enabled, created_at)
      VALUES ($1, $2, $3, $4, NOW())
      ON CONFLICT (item_type, item_id, user_id) DO UPDATE SET is_enabled = $4, updated_at = NOW()
    `,
    [type, item.id, userId, isEnabled],
  );

// Ids of the users subscribed to the item (whether they can read it is not checked)
const getSubscriberUserIds = async (type, item) => {
  const { rows } = await sails.sendNativeQuery(
    'SELECT user_id, is_enabled FROM item_subscription WHERE item_type = $1 AND item_id = $2',
    [type, item.id],
  );

  const userIds = new Set(rows.filter((row) => row.is_enabled).map((row) => row.user_id));

  if (item.ownerUserId && !rows.some((row) => row.user_id === item.ownerUserId)) {
    userIds.add(item.ownerUserId);
  }

  return [...userIds];
};

const notifySession = async (session) => {
  const type = session.item_type;
  const item = await getItem(type, session.item_id);
  const editor = await User.qm.getOneById(session.user_id);

  if (!item || !editor) {
    return [];
  }

  const userIds = (await getSubscriberUserIds(type, item)).filter((userId) => userId !== editor.id);

  const users = await User.qm.getByIds(userIds, {
    withDeactivated: false,
  });

  const readers = [];

  // eslint-disable-next-line no-restricted-syntax
  for (const user of users) {
    // eslint-disable-next-line no-await-in-loop
    const { canRead } = await getPermissions(type, item, user);

    if (canRead) {
      readers.push(user);
    }
  }

  if (readers.length === 0) {
    return [];
  }

  const notifications = await Notification.qm.create(
    readers.map((user) => ({
      type: NotificationTypeByItemType[type],
      data: {
        [type]: {
          id: item.id,
          name: item.name,
        },
        startedAt: new Date(session.started_at).toISOString(),
        endedAt: new Date(session.last_edited_at).toISOString(),
      },
      userId: user.id,
      creatorUserId: editor.id,
      [type === ItemTypes.PAGE ? 'pageId' : 'sheetId']: item.id,
    })),
  );

  const presentedEditor = sails.helpers.users.presentOne(editor, {});

  notifications.forEach((notification) => {
    sails.sockets.broadcast(`user:${notification.userId}`, 'notificationCreate', {
      item: notification,
      included: {
        users: [presentedEditor],
      },
    });
  });

  return notifications;
};

const DEFAULT_IDLE_MINUTES = 15;

// Ends the sessions idle for `idleMinutes` (the instance setting when omitted) and sends their
// notifications. Resolves to the notifications created.
const sweep = async ({ idleMinutes } = {}) => {
  let minutes = idleMinutes;

  if (_.isUndefined(minutes)) {
    const config = await Config.qm.getOneMain();
    minutes = (config && config.editNotificationIdleMinutes) || DEFAULT_IDLE_MINUTES;
  }

  const { rows: sessions } = await sails.sendNativeQuery(
    `
      DELETE FROM edit_session
      WHERE last_edited_at <= NOW() - make_interval(mins => $1::int)
      RETURNING *
    `,
    [minutes],
  );

  const now = Date.now();

  lastWriteAtByKey.forEach((lastWriteAt, key) => {
    if (now - lastWriteAt >= WRITE_INTERVAL) {
      lastWriteAtByKey.delete(key);
    }
  });

  const notifications = [];

  // eslint-disable-next-line no-restricted-syntax
  for (const session of sessions) {
    try {
      // eslint-disable-next-line no-await-in-loop
      notifications.push(...(await notifySession(session)));
    } catch (error) {
      sails.log.error(
        `Could not notify the edits of ${session.item_type} ${session.item_id}: ${error}`,
      );
    }
  }

  return notifications;
};

let sweepInterval = null;

const start = () => {
  if (!sweepInterval) {
    sweepInterval = setInterval(() => {
      sweep().catch((error) => {
        sails.log.error(`Could not sweep the editing sessions: ${error}`);
      });
    }, SWEEP_INTERVAL);
  }
};

const stop = () => {
  clearInterval(sweepInterval);
  sweepInterval = null;
};

// Marks the user's unread edit notifications of the item of `record` (an item or a tab) as read,
// when they open it
const readForUser = async (type, record, user, request) => {
  const item = await getOwnerItem(type, record);

  if (!item) {
    return [];
  }

  const notifications = await Notification.qm.update(
    {
      userId: user.id,
      [type === ItemTypes.PAGE ? 'pageId' : 'sheetId']: item.id,
      isRead: false,
    },
    {
      isRead: true,
    },
  );

  notifications.forEach((notification) => {
    sails.sockets.broadcast(
      `user:${notification.userId}`,
      'notificationUpdate',
      {
        item: notification,
      },
      request,
    );
  });

  return notifications;
};

// The notifications without the edit notifications of items the user can no longer read
const filterReadable = async (notifications, user) => {
  const readableByKey = {};

  // eslint-disable-next-line no-restricted-syntax
  for (const notification of notifications) {
    const type = notification.pageId ? ItemTypes.PAGE : notification.sheetId && ItemTypes.SHEET;
    const id = notification.pageId || notification.sheetId;
    const key = `${type}:${id}`;

    if (type && !(key in readableByKey)) {
      // eslint-disable-next-line no-await-in-loop
      const item = await getItem(type, id);

      // eslint-disable-next-line no-await-in-loop
      readableByKey[key] = !!item && (await getPermissions(type, item, user)).canRead;
    }
  }

  return notifications.filter((notification) => {
    if (notification.pageId) {
      return readableByKey[`${ItemTypes.PAGE}:${notification.pageId}`];
    }

    if (notification.sheetId) {
      return readableByKey[`${ItemTypes.SHEET}:${notification.sheetId}`];
    }

    return true;
  });
};

// Removes the sessions, subscriptions and notifications of deleted items (and their tabs)
const deleteForItems = async (type, ids) => {
  if (ids.length === 0) {
    return;
  }

  await sails.sendNativeQuery(
    'DELETE FROM edit_session WHERE item_type = $1 AND item_id = ANY($2)',
    [type, ids],
  );

  await sails.sendNativeQuery(
    'DELETE FROM item_subscription WHERE item_type = $1 AND item_id = ANY($2)',
    [type, ids],
  );

  await Notification.qm.delete({
    [type === ItemTypes.PAGE ? 'pageId' : 'sheetId']: ids,
  });
};

module.exports = {
  ItemTypes,
  getOwnerItem,
  trackEdit,
  isSubscribed,
  setSubscribed,
  sweep,
  start,
  stop,
  readForUser,
  filterReadable,
  deleteForItems,
  // for tests
  reset: () => lastWriteAtByKey.clear(),
};
