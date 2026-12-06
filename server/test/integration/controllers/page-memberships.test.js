const { expect } = require('chai');

const { createUser, createProject, makeApi } = require('../../fixtures');

describe('Page memberships (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let root;
  let child;

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'member', 'other']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'Membership project' });

    root = (
      await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Members root',
      })
    ).body.item;

    child = (
      await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Members child',
        parentId: root.id,
      })
    ).body.item;
  });

  let pageMembership;

  it('adds a member to a root page', async () => {
    expect((await api.member.get(`/pages/${child.id}`)).status).to.equal(404);

    const response = await api.manager.post(`/pages/${root.id}/memberships`, {
      userId: users.member.id,
      role: 'viewer',
    });

    expect(response.status).to.equal(200);

    pageMembership = response.body.item;

    expect(pageMembership).to.include({
      pageId: root.id,
      userId: users.member.id,
      role: 'viewer',
    });

    expect((await api.member.get(`/pages/${child.id}`)).status).to.equal(200);
    expect((await api.member.patch(`/pages/${child.id}`, { name: 'No' })).status).to.equal(403);
  });

  it('rejects a duplicate membership', async () => {
    const response = await api.manager.post(`/pages/${root.id}/memberships`, {
      userId: users.member.id,
      role: 'editor',
    });

    expect(response.status).to.equal(409);
  });

  it('rejects a membership on a sub-page', async () => {
    const response = await api.manager.post(`/pages/${child.id}/memberships`, {
      userId: users.other.id,
      role: 'editor',
    });

    expect(response.status).to.equal(422);
  });

  it('rejects an unknown role', async () => {
    const response = await api.manager.post(`/pages/${root.id}/memberships`, {
      userId: users.other.id,
      role: 'owner',
    });

    expect(response.status).to.equal(400);
  });

  it('updates the role of a member', async () => {
    const response = await api.manager.patch(`/page-memberships/${pageMembership.id}`, {
      role: 'editor',
    });

    expect(response.status).to.equal(200);
    expect(response.body.item.role).to.equal('editor');

    expect((await api.member.patch(`/pages/${child.id}`, { name: 'Yes' })).status).to.equal(200);
  });

  it('does not let a member manage members', async () => {
    const response = await api.member.patch(`/page-memberships/${pageMembership.id}`, {
      role: 'viewer',
    });

    expect(response.status).to.equal(403);
  });

  it('hides memberships from non-members', async () => {
    const response = await api.other.patch(`/page-memberships/${pageMembership.id}`, {
      role: 'viewer',
    });

    expect(response.status).to.equal(404);
  });

  it('removes a member', async () => {
    const response = await api.manager.delete(`/page-memberships/${pageMembership.id}`);

    expect(response.status).to.equal(200);
    expect(response.body.item.id).to.equal(pageMembership.id);

    expect(await PageMembership.qm.getOneById(pageMembership.id)).to.equal(undefined);
    expect((await api.member.get(`/pages/${child.id}`)).status).to.equal(404);
  });

  it('lets a member leave a page', async () => {
    const { item } = (
      await api.manager.post(`/pages/${root.id}/memberships`, {
        userId: users.other.id,
        role: 'viewer',
      })
    ).body;

    const response = await api.other.delete(`/page-memberships/${item.id}`);

    expect(response.status).to.equal(200);
    expect((await api.other.get(`/pages/${root.id}`)).status).to.equal(404);
  });
});
