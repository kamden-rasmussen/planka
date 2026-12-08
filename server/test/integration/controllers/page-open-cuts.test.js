const { expect } = require('chai');

const { createUser, createProject, makeApi } = require('../../fixtures');

describe('Page open cuts (controllers)', () => {
  const users = {};
  const api = {};
  let page;

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'reader', 'stranger']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ name: key });

      users[key] = { user, accessToken };
      api[key] = makeApi(accessToken);
    }

    const project = await createProject(users.manager.user, { name: 'Open cuts project' });

    const response = await api.manager.post(`/projects/${project.id}/pages`, {
      position: 65536,
      name: 'Agenda',
      content: '{% cut "A" %}x{% endcut %}',
    });

    page = response.body.item;

    await PagePermission.qm.createOne({
      pageId: page.id,
      userId: users.reader.user.id,
      canRead: true,
      canWrite: false,
    });
  });

  it('starts empty and never leaks the Yjs state', async () => {
    const response = await api.manager.get(`/pages/${page.id}`);

    expect(response.body.item.openCuts).to.deep.equal([]);
    expect(response.body.item).to.not.have.property('yjs_state');

    const list = await api.manager.get('/pages');
    list.body.items.forEach((item) => expect(item).to.not.have.property('yjs_state'));
  });

  it('lets a writer set the open cuts, broadcasts them and keeps the content', async () => {
    const originalBroadcast = sails.helpers.pages.broadcast;
    const sent = [];

    sails.helpers.pages.broadcast = {
      with: async ({ userIds, messages }) => {
        sent.push({ userIds, messages });
      },
    };

    try {
      const response = await api.manager.put(`/pages/${page.id}/open-cuts`, {
        openCuts: ['A', 'A/B', 'A', 'Program#1'],
      });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(response.body.item.openCuts).to.deep.equal(['A', 'A/B', 'Program#1']);
    } finally {
      sails.helpers.pages.broadcast = originalBroadcast;
    }

    expect(sent).to.have.lengthOf(1);
    expect(sent[0].messages).to.deep.equal([
      {
        event: 'pageOpenCutsUpdate',
        data: { item: { id: page.id, openCuts: ['A', 'A/B', 'Program#1'] } },
      },
    ]);
    expect(sent[0].userIds).to.include(users.reader.user.id);
    expect(sent[0].userIds).to.include(users.manager.user.id);
    expect(sent[0].userIds).to.not.include(users.stranger.user.id);

    const shown = await api.reader.get(`/pages/${page.id}`);

    expect(shown.body.item.openCuts).to.deep.equal(['A', 'A/B', 'Program#1']);
    expect(shown.body.item.content).to.equal(page.content);
  });

  it('refuses a reader, a stranger and invalid bodies', async () => {
    expect((await api.reader.put(`/pages/${page.id}/open-cuts`, { openCuts: [] })).status).to.equal(
      403,
    );
    expect(
      (await api.stranger.put(`/pages/${page.id}/open-cuts`, { openCuts: [] })).status,
    ).to.equal(404);
    expect(
      (await api.manager.put(`/pages/${page.id}/open-cuts`, { openCuts: 'A' })).status,
    ).to.equal(422);
    expect(
      (await api.manager.put(`/pages/${page.id}/open-cuts`, { openCuts: [1] })).status,
    ).to.equal(422);
    expect(
      (
        await api.manager.put(`/pages/${page.id}/open-cuts`, {
          openCuts: Array.from({ length: 501 }, (_, i) => `k${i}`),
        })
      ).status,
    ).to.equal(422);
  });
});
