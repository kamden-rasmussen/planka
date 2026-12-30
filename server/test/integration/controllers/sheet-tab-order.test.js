const { expect } = require('chai');

const { createUser, createProject, createBoard, makeApi } = require('../../fixtures');

describe('Sheet tab order (controllers)', () => {
  let api;
  let otherApi;
  let project;

  before(async () => {
    const { user, accessToken } = await createUser({ name: 'to-manager' });
    const other = await createUser({ name: 'to-other' });

    api = makeApi(accessToken);
    otherApi = makeApi(other.accessToken);
    project = await createProject(user, { name: 'Tab order project' });
    await createBoard(project, user);
  });

  const createSheet = async (body) =>
    (await api.post(`/projects/${project.id}/sheets`, body)).body.item;

  it('moves any tab anywhere, the sheet itself included, and copies the order', async () => {
    const owner = await createSheet({ position: 65536, name: 'Speakers' });
    const tab = (name, position) =>
      createSheet({ position, name, isTab: true, parentId: owner.id });

    const music = await tab('Music', 65536);
    const sunday = await tab('This Sunday', 131072);

    expect(owner.tabPosition).to.equal(null);

    const ids = [sunday.id, owner.id, music.id];
    const response = await api.post(`/sheets/${owner.id}/tab-order`, { ids });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);
    expect(response.body.items.map((item) => item.id)).to.deep.equal(ids);
    expect(response.body.items.map((item) => item.tabPosition || item.position)).to.deep.equal([
      65536, 131072, 196608,
    ]);
    // The sheet's place among the sheets is left alone
    expect(response.body.items[1].position).to.equal(65536);

    const copy = await api.post(`/sheets/${owner.id}/duplicate`, {});
    expect(copy.body.item.tabPosition).to.equal(131072);
  });

  it('refuses an order that is incomplete, repeated, for a tab, or from a stranger', async () => {
    const owner = await createSheet({ position: 196608, name: 'Other' });
    const tab = await createSheet({
      position: 65536,
      name: 'B',
      isTab: true,
      parentId: owner.id,
    });

    const reorder = (id, ids, client = api) => client.post(`/sheets/${id}/tab-order`, { ids });

    expect((await reorder(owner.id, [tab.id])).status).to.equal(422);
    expect((await reorder(owner.id, [tab.id, tab.id])).status).to.equal(422);
    expect((await reorder(owner.id, 'nope')).status).to.equal(422);
    expect((await reorder(tab.id, [tab.id])).status).to.equal(422);
    expect((await reorder(owner.id, [tab.id, owner.id], otherApi)).status).to.equal(404);
  });
});
