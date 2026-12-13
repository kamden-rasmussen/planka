const { expect } = require('chai');

const { createUser, createProject, makeApi } = require('../../fixtures');
const editNotifications = require('../../../utils/edit-notifications');

describe('Edit notifications of pages and sheets (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let page;
  let sheet;
  let readerGrant;

  const editPage = async (as, id, content) => {
    const response = await api[as].patch(`/pages/${id}`, {
      content,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
  };

  const notificationsOf = (key, criteria = {}) =>
    Notification.find({
      userId: users[key].id,
      ...criteria,
    });

  const getSubscription = (as, type, id) => api[as].get(`/${type}s/${id}/edit-subscription`);

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['owner', User.Roles.PROJECT_OWNER],
      ['editor', User.Roles.BOARD_USER],
      ['reader', User.Roles.BOARD_USER],
      ['stranger', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: `edits-${key}` });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.owner, { name: 'Edits project' });

    page = (
      await api.owner.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Sacrament Agenda',
      })
    ).body.item;

    await api.owner.post(`/pages/${page.id}/permissions`, {
      userId: users.editor.id,
      canRead: true,
      canWrite: true,
    });

    readerGrant = (
      await api.owner.post(`/pages/${page.id}/permissions`, {
        userId: users.reader.id,
        canRead: true,
      })
    ).body.item;

    sheet = (
      await api.owner.post(`/projects/${project.id}/sheets`, {
        position: 65536,
        name: 'Speakers',
      })
    ).body.item;

    await api.owner.post(`/sheets/${sheet.id}/permissions`, {
      userId: users.editor.id,
      canRead: true,
      canWrite: true,
    });
  });

  beforeEach(async () => {
    editNotifications.reset();
    await sails.sendNativeQuery('DELETE FROM edit_session');
    await Notification.destroy({ userId: _.map(users, 'id') });
  });

  after(async () => {
    await Config.qm.updateOneMain({ editNotificationIdleMinutes: 15 });
  });

  it('subscribes the owner by default and not the other readers', async () => {
    const owner = await getSubscription('owner', 'page', page.id);

    expect(owner.status).to.equal(200);
    expect(owner.body.item).to.deep.equal({ pageId: page.id, isSubscribed: true });

    expect((await getSubscription('reader', 'page', page.id)).body.item.isSubscribed).to.equal(
      false,
    );
  });

  it('hides the switch of an item the user cannot read', async () => {
    expect((await getSubscription('stranger', 'page', page.id)).status).to.equal(404);
    expect((await getSubscription('stranger', 'sheet', sheet.id)).status).to.equal(404);

    const response = await api.stranger.put(`/pages/${page.id}/edit-subscription`, {
      isSubscribed: true,
    });

    expect(response.status).to.equal(404);
  });

  it('sends one notification per editing session, after it is idle, not to the editor', async () => {
    await editPage('editor', page.id, 'First');
    await editPage('editor', page.id, 'Second');
    await editNotifications.trackEdit('page', page.id, users.editor.id, { isForced: true });

    // Still in the session: nothing yet
    expect(await editNotifications.sweep({ idleMinutes: 60 })).to.have.length(0);
    expect(await notificationsOf('owner')).to.have.length(0);

    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications.map((notification) => notification.userId)).to.deep.equal([
      users.owner.id,
    ]);

    const [notification] = notifications;

    expect(notification.type).to.equal(Notification.Types.EDIT_PAGE);
    expect(notification.pageId).to.equal(page.id);
    expect(notification.cardId).to.equal(null);
    expect(notification.creatorUserId).to.equal(users.editor.id);
    expect(notification.data.page).to.deep.equal({ id: page.id, name: 'Sacrament Agenda' });
    expect(notification.data.startedAt).to.be.a('string');

    // The session is over
    expect(await editNotifications.sweep({ idleMinutes: 0 })).to.have.length(0);

    const listed = await api.owner.get('/notifications');
    expect(listed.body.items.map((item) => item.id)).to.include(notification.id);
  });

  it('subscribes an editor, who is then notified of the edits of others', async () => {
    expect((await getSubscription('editor', 'page', page.id)).body.item.isSubscribed).to.equal(
      true,
    );

    await editPage('owner', page.id, 'By the owner');
    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications.map((notification) => notification.userId)).to.deep.equal([
      users.editor.id,
    ]);
  });

  it('lets a reader turn notifications on, and anyone turn them off', async () => {
    const on = await api.reader.put(`/pages/${page.id}/edit-subscription`, {
      isSubscribed: true,
    });

    expect(on.status, JSON.stringify(on.body)).to.equal(200);
    expect(on.body.item.isSubscribed).to.equal(true);

    const off = await api.owner.put(`/pages/${page.id}/edit-subscription`, {
      isSubscribed: false,
    });

    expect(off.body.item.isSubscribed).to.equal(false);
    expect((await getSubscription('owner', 'page', page.id)).body.item.isSubscribed).to.equal(
      false,
    );

    await editPage('editor', page.id, 'Third');
    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications.map((notification) => notification.userId)).to.deep.equal([
      users.reader.id,
    ]);

    await api.owner.put(`/pages/${page.id}/edit-subscription`, {
      isSubscribed: true,
    });
  });

  it('does not notify, nor list notifications to, users who lost read access', async () => {
    await editPage('editor', page.id, 'Fourth');
    const [notification] = (await editNotifications.sweep({ idleMinutes: 0 })).filter(
      (item) => item.userId === users.reader.id,
    );

    expect(notification).to.not.equal(undefined);

    const removed = await api.owner.delete(`/page-permissions/${readerGrant.id}`);
    expect(removed.status, JSON.stringify(removed.body)).to.equal(200);

    const listed = await api.reader.get('/notifications');
    expect(listed.body.items.map((item) => item.id)).to.not.include(notification.id);
    expect((await api.reader.get(`/notifications/${notification.id}`)).status).to.equal(404);

    await editPage('editor', page.id, 'Fifth');
    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications.map((item) => item.userId)).to.not.include(users.reader.id);
  });

  it('counts the edits of a tab as edits of its page', async () => {
    const tab = (
      await api.owner.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Music',
        parentId: page.id,
        isTab: true,
      })
    ).body.item;

    expect(tab.isTab).to.equal(true);

    await editPage('editor', tab.id, 'Hymns');
    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications.map((item) => [item.userId, item.pageId])).to.deep.equal([
      [users.owner.id, page.id],
    ]);

    expect((await getSubscription('owner', 'page', tab.id)).body.item.pageId).to.equal(page.id);
  });

  it('notifies the edits of a sheet', async () => {
    const response = await api.editor.post(`/sheets/${sheet.id}/operations`, {
      operations: [{ op: 'addColumn', name: 'Name', type: 'text' }],
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    const notifications = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notifications).to.have.length(1);
    expect(notifications[0].userId).to.equal(users.owner.id);
    expect(notifications[0].type).to.equal(Notification.Types.EDIT_SHEET);
    expect(notifications[0].sheetId).to.equal(sheet.id);
    expect(notifications[0].data.sheet.name).to.equal('Speakers');
  });

  it('waits for the idle time set by an admin (15 to 60 minutes)', async () => {
    expect(
      (await api.owner.patch('/config', { editNotificationIdleMinutes: 30 })).status,
    ).to.be.oneOf([403, 404]);
    expect((await api.admin.patch('/config', { editNotificationIdleMinutes: 20 })).status).to.equal(
      400,
    );

    const response = await api.admin.patch('/config', { editNotificationIdleMinutes: 30 });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(response.body.item.editNotificationIdleMinutes).to.equal(30);

    await editPage('editor', page.id, 'Sixth');
    await sails.sendNativeQuery(
      "UPDATE edit_session SET last_edited_at = NOW() - INTERVAL '20 minutes'",
    );

    expect(await editNotifications.sweep()).to.have.length(0);

    await sails.sendNativeQuery(
      "UPDATE edit_session SET last_edited_at = NOW() - INTERVAL '31 minutes'",
    );

    expect(await editNotifications.sweep()).to.have.length(1);
  });

  it('reads the edit notifications of an item when its user opens it (or one of its tabs)', async () => {
    await editPage('editor', page.id, 'Seventh');
    const [notification] = await editNotifications.sweep({ idleMinutes: 0 });

    expect(notification.isRead).to.equal(false);

    const tab = await Page.findOne({ parentId: page.id, isTab: true });
    const read = await editNotifications.readForUser('page', tab, users.owner);

    expect(read.map((item) => item.id)).to.deep.equal([notification.id]);
    expect((await Notification.findOne(notification.id)).isRead).to.equal(true);
  });

  it('removes the notifications and subscriptions of a deleted page', async () => {
    await editPage('editor', page.id, 'Last');
    await editNotifications.sweep({ idleMinutes: 0 });

    expect(await notificationsOf('owner', { pageId: page.id })).to.have.length(1);

    const response = await api.owner.delete(`/pages/${page.id}`);
    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    expect(await notificationsOf('owner', { pageId: page.id })).to.have.length(0);

    const { rows } = await sails.sendNativeQuery(
      "SELECT * FROM item_subscription WHERE item_type = 'page' AND item_id = $1",
      [page.id],
    );

    expect(rows).to.have.length(0);
  });
});
