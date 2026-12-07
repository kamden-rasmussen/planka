const { expect } = require('chai');
const supertest = require('supertest');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Page shareable users (controller)', () => {
  const users = {};
  const api = {};
  let page;
  let childPage;

  const search = (as, pageId, query = '') =>
    api[as].get(`/pages/${pageId}/shareable-users${query}`);

  const names = (response) => response.body.items.map((item) => item.name);

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['manager', User.Roles.BOARD_USER],
      ['owner', User.Roles.BOARD_USER],
      ['pageAdmin', User.Roles.BOARD_USER],
      ['writer', User.Roles.BOARD_USER],
      ['member', User.Roles.BOARD_USER],
      ['grantee', User.Roles.BOARD_USER],
      ['deactivated', User.Roles.BOARD_USER],
      ['outsider', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: `Shr ${key}` });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    const project = await createProject(users.manager, { name: 'Shareable project' });
    const board = await createBoard(project, users.manager);
    const otherBoard = await createBoard(project, users.manager, { name: 'Second board' });

    await addBoardMember(board, users.owner);
    await addBoardMember(board, users.pageAdmin);
    await addBoardMember(board, users.writer);
    await addBoardMember(otherBoard, users.member);
    await addBoardMember(board, users.deactivated);

    // A different project, whose members must not show up
    const otherProject = await createProject(users.outsider, { name: 'Other project' });
    await createBoard(otherProject, users.outsider);

    await User.qm.updateOne(
      { id: users.member.id },
      { username: 'shr_member_user', email: 'secret-member@test.test' },
    );
    await User.qm.updateOne({ id: users.deactivated.id }, { isDeactivated: true });

    const response = await api.owner.post(`/projects/${project.id}/pages`, {
      position: 65536,
      name: 'Root',
    });
    page = response.body.item;

    const childResponse = await api.owner.post(`/projects/${project.id}/pages`, {
      position: 65536,
      name: 'Child',
      parentId: page.id,
    });
    childPage = childResponse.body.item;

    await api.owner.post(`/pages/${page.id}/permissions`, {
      userId: users.pageAdmin.id,
      isAdmin: true,
    });
    await api.owner.post(`/pages/${page.id}/permissions`, {
      userId: users.writer.id,
      canWrite: true,
    });
    // A grantee who is not a board member: found through the grant on the ancestor
    await api.owner.post(`/pages/${page.id}/permissions`, {
      userId: users.grantee.id,
    });
  });

  describe('access', () => {
    it('requires authentication', async () => {
      const response = await supertest(sails.hooks.http.app).get(
        `/api/pages/${page.id}/shareable-users`,
      );

      expect(response.status).to.equal(401);
    });

    it('is allowed to the owner and to a page admin', async () => {
      expect((await search('owner', page.id)).status).to.equal(200);
      expect((await search('pageAdmin', page.id)).status).to.equal(200);
    });

    it('is allowed to a project manager and an admin', async () => {
      expect((await search('manager', page.id)).status).to.equal(200);
      expect((await search('admin', page.id)).status).to.equal(200);
    });

    it('gives 403 to a user who can read but not manage', async () => {
      expect((await search('writer', page.id)).status).to.equal(403);
    });

    it('gives 404 to a user who cannot read the page', async () => {
      expect((await search('member', page.id)).status).to.equal(404);
      expect((await search('outsider', page.id)).status).to.equal(404);
    });

    it('gives 404 for an unknown page', async () => {
      expect((await search('owner', '1357158568008091264')).status).to.equal(404);
    });
  });

  describe('scope', () => {
    it('returns project board members, managers, grantees and the owner to a non-admin', async () => {
      const response = await search('owner', page.id, '?search=Shr');

      expect(response.status).to.equal(200);
      expect(names(response)).to.have.members([
        'Shr manager',
        'Shr owner',
        'Shr pageAdmin',
        'Shr writer',
        'Shr member', // Member of another board of the same project
        'Shr grantee',
      ]);
    });

    it('finds users through grants on ancestors', async () => {
      const response = await search('owner', childPage.id, '?search=Shr grantee');

      expect(names(response)).to.deep.equal(['Shr grantee']);
    });

    it('excludes deactivated users and members of other projects', async () => {
      const response = await search('owner', page.id, '?search=Shr');

      expect(names(response)).to.not.include('Shr deactivated');
      expect(names(response)).to.not.include('Shr outsider');
    });

    it('lets an admin search every active user', async () => {
      const response = await search('admin', page.id, '?search=Shr');

      expect(names(response)).to.include('Shr outsider');
      expect(names(response)).to.not.include('Shr deactivated');
    });
  });

  describe('search', () => {
    it('matches the name prefix case-insensitively', async () => {
      const response = await search('owner', page.id, '?search=shr MEM');

      expect(names(response)).to.deep.equal(['Shr member']);
    });

    it('matches the username prefix', async () => {
      const response = await search('owner', page.id, '?search=SHR_member');

      expect(names(response)).to.deep.equal(['Shr member']);
    });

    it('does not match substrings', async () => {
      expect(names(await search('owner', page.id, '?search=member'))).to.deep.equal([]);
    });

    it('treats wildcard characters literally', async () => {
      expect(names(await search('owner', page.id, '?search=%'))).to.deep.equal([]);
    });

    it('matches the email prefix for admins only', async () => {
      const asAdmin = await search('admin', page.id, '?search=secret-member');
      const asOwner = await search('owner', page.id, '?search=secret-member');

      expect(names(asAdmin)).to.deep.equal(['Shr member']);
      expect(names(asOwner)).to.deep.equal([]);
    });

    it('returns at most 20 results', async () => {
      for (let i = 0; i < 22; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await createUser({ name: `Bulk ${i}` });
      }

      const response = await search('admin', page.id, '?search=Bulk');

      expect(response.body.items).to.have.lengthOf(20);
    });
  });

  describe('fields', () => {
    it('exposes only public fields to non-admins', async () => {
      const response = await search('owner', page.id, '?search=Shr member');
      const [item] = response.body.items;

      expect(Object.keys(item).sort()).to.deep.equal(['avatar', 'id', 'name', 'username']);
      expect(JSON.stringify(response.body)).to.not.include('secret-member');
    });

    it('adds the email for admins', async () => {
      const response = await search('admin', page.id, '?search=Shr member');

      expect(response.body.items[0].email).to.equal('secret-member@test.test');
    });
  });
});
