const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

const ALL = {
  canRead: true,
  canComment: true,
  canWrite: true,
  canDelete: true,
  canManage: true,
};

const NONE = {
  canRead: false,
  canComment: false,
  canWrite: false,
  canDelete: false,
  canManage: false,
  isOwner: false,
};

describe('Page permissions (controllers)', () => {
  const users = {};
  const api = {};
  let project;

  const createPage = async (as, values) => {
    const response = await api[as].post(`/projects/${project.id}/pages`, {
      position: 65536,
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const grant = async (as, page, user, rights) => {
    const response = await api[as].post(`/pages/${page.id}/permissions`, {
      userId: user.id,
      ...rights,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  const getPermissions = (page, key) =>
    sails.helpers.pages.getPermissions.with({
      page,
      user: users[key],
    });

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['manager', User.Roles.BOARD_USER],
      ['owner', User.Roles.BOARD_USER],
      ['pageAdmin', User.Roles.BOARD_USER],
      ['reader', User.Roles.BOARD_USER],
      ['writer', User.Roles.BOARD_USER],
      ['newcomer', User.Roles.BOARD_USER],
      ['stranger', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    // A private project: the admin is neither a manager nor a board member of it
    project = await createProject(users.manager, {
      name: 'Permissions project',
    });

    const board = await createBoard(project, users.manager);

    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['owner', 'pageAdmin', 'reader', 'writer', 'newcomer']) {
      // eslint-disable-next-line no-await-in-loop
      await addBoardMember(board, users[key]);
    }
  });

  describe('root page creation', () => {
    it('is allowed to a board member of the project, who becomes the owner', async () => {
      const page = await createPage('owner', { name: 'Board member root' });

      expect(page.ownerUserId).to.equal(users.owner.id);
      expect(await getPermissions(page, 'owner')).to.deep.equal({
        ...ALL,
        isOwner: true,
      });
    });

    it('is denied to a user who is not a member of the project', async () => {
      const response = await api.stranger.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Nope',
      });

      expect(response.status).to.equal(404);
    });
  });

  describe('a page tree', () => {
    // root (owner) > child > grandchild
    let root;
    let child;
    let grandchild;

    before(async () => {
      root = await createPage('owner', { name: 'Root' });
      child = await createPage('owner', { name: 'Child', parentId: root.id });
      grandchild = await createPage('owner', {
        name: 'Grandchild',
        parentId: child.id,
      });

      await grant('owner', root, users.pageAdmin, { isAdmin: true });
      await grant('owner', root, users.reader, { canRead: true });
      await grant('owner', child, users.writer, { canWrite: true });
    });

    it('gives the owner every right on the subtree, also on sub-pages owned by others', async () => {
      const subPage = await createPage('pageAdmin', {
        name: 'By page admin',
        parentId: child.id,
      });

      expect(subPage.ownerUserId).to.equal(users.pageAdmin.id);
      expect(await getPermissions(subPage, 'owner')).to.deep.equal({
        ...ALL,
        isOwner: true,
      });
      expect(await getPermissions(subPage, 'pageAdmin')).to.deep.equal({
        ...ALL,
        isOwner: true,
      });

      expect((await api.owner.patch(`/pages/${subPage.id}`, { name: 'Renamed' })).status).to.equal(
        200,
      );

      expect((await api.owner.delete(`/pages/${subPage.id}`)).status).to.equal(200);
    });

    it('inherits grants down the tree, and unions them', async () => {
      expect(await getPermissions(grandchild, 'reader')).to.deep.equal({
        ...NONE,
        canRead: true,
      });

      expect(await getPermissions(grandchild, 'writer')).to.deep.equal({
        ...NONE,
        canRead: true,
        canComment: true,
        canWrite: true,
      });

      // Not inherited upwards
      expect(await getPermissions(root, 'writer')).to.deep.equal(NONE);

      const extraGrant = await grant('owner', child, users.reader, {
        canDelete: true,
      });

      expect(extraGrant).to.include({
        canRead: true,
        canDelete: true,
        canWrite: false,
      });
      expect(await getPermissions(grandchild, 'reader')).to.deep.equal({
        ...NONE,
        canRead: true,
        canComment: true,
        canDelete: true,
      });

      expect(await getPermissions(root, 'reader')).to.deep.equal({
        ...NONE,
        canRead: true,
      });

      await api.owner.delete(`/page-permissions/${extraGrant.id}`);
    });

    it('answers 404 without read access', async () => {
      const responses = await Promise.all([
        api.writer.get(`/pages/${root.id}`),
        api.writer.patch(`/pages/${root.id}`, { name: 'No' }),
        api.writer.delete(`/pages/${root.id}`),
        api.writer.post(`/pages/${root.id}/duplicate`),
        api.writer.post(`/pages/${root.id}/permissions`, {
          userId: users.writer.id,
        }),
        api.stranger.get(`/pages/${grandchild.id}`),
        api.stranger.patch(`/pages/${grandchild.id}`, { content: 'No' }),
        api.stranger.post(`/projects/${project.id}/pages`, {
          position: 65536,
          name: 'No',
          parentId: grandchild.id,
        }),
      ]);

      expect(responses.map(({ status }) => status)).to.deep.equal([
        404, 404, 404, 404, 404, 404, 404, 404,
      ]);
    });

    it('lists only the readable pages, with the grants on them', async () => {
      const writerResponse = await api.writer.get('/pages');
      const writerPageIds = writerResponse.body.items.map(({ id }) => id);

      expect(writerPageIds).to.include.members([child.id, grandchild.id]);
      expect(writerPageIds).to.not.include(root.id);

      const writerGrantPageIds = writerResponse.body.included.pagePermissions.map(
        ({ pageId }) => pageId,
      );

      expect(writerGrantPageIds).to.include(child.id);
      expect(writerGrantPageIds).to.not.include(root.id);

      const strangerResponse = await api.stranger.get('/pages');
      expect(strangerResponse.body.items.map(({ id }) => id)).to.not.include(root.id);

      // Grants on ancestors the user cannot read are not shown
      const showResponse = await api.writer.get(`/pages/${grandchild.id}`);

      expect(showResponse.status).to.equal(200);
      expect(showResponse.body.included.pagePermissions.map(({ pageId }) => pageId)).to.deep.equal([
        child.id,
      ]);

      const readerShowResponse = await api.reader.get(`/pages/${grandchild.id}`);
      expect(readerShowResponse.body.included.pagePermissions).to.have.lengthOf(3);
    });

    it('requires write access to edit and to create sub-pages', async () => {
      expect((await api.reader.patch(`/pages/${child.id}`, { name: 'No' })).status).to.equal(403);
      expect((await api.writer.patch(`/pages/${child.id}`, { content: 'Yes' })).status).to.equal(
        200,
      );

      const response = await api.reader.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'No',
        parentId: child.id,
      });

      expect(response.status).to.equal(403);

      const subPage = await createPage('writer', {
        name: 'By writer',
        parentId: grandchild.id,
      });
      expect(subPage.ownerUserId).to.equal(users.writer.id);
    });

    it('gates delete: a write-only grantee cannot delete', async () => {
      expect((await api.writer.delete(`/pages/${grandchild.id}`)).status).to.equal(403);
      expect((await api.writer.delete(`/pages/${child.id}`)).status).to.equal(403);
      expect((await api.reader.delete(`/pages/${grandchild.id}`)).status).to.equal(403);

      const throwaway = await createPage('owner', {
        name: 'Throwaway',
        parentId: child.id,
      });
      const deleteGrant = await grant('owner', throwaway, users.writer, {
        canDelete: true,
      });

      expect(deleteGrant.canRead).to.equal(true);
      expect((await api.writer.delete(`/pages/${throwaway.id}`)).status).to.equal(200);
      expect(await PagePermission.qm.getOneById(deleteGrant.id)).to.equal(undefined);
    });

    it('requires managing the page to move it to another tree', async () => {
      const otherRoot = await createPage('writer', { name: 'Writer root' });

      const response = await api.writer.patch(`/pages/${grandchild.id}`, {
        parentId: otherRoot.id,
      });

      expect(response.status).to.equal(403);
      expect(
        (await api.writer.patch(`/pages/${grandchild.id}`, { parentId: null })).status,
      ).to.equal(403);
    });

    it('lets a page admin manage grants on the subtree', async () => {
      const newcomerGrant = await grant('pageAdmin', grandchild, users.newcomer, {
        canRead: true,
      });

      expect((await api.newcomer.get(`/pages/${grandchild.id}`)).status).to.equal(200);

      const updateResponse = await api.pageAdmin.patch(`/page-permissions/${newcomerGrant.id}`, {
        canWrite: true,
      });

      expect(updateResponse.status).to.equal(200);
      expect(updateResponse.body.item).to.include({
        canRead: true,
        canWrite: true,
      });

      expect((await api.pageAdmin.delete(`/page-permissions/${newcomerGrant.id}`)).status).to.equal(
        200,
      );

      expect((await api.newcomer.get(`/pages/${grandchild.id}`)).status).to.equal(404);
    });

    it('does not let a non-manager manage grants', async () => {
      const response = await api.writer.post(`/pages/${child.id}/permissions`, {
        userId: users.newcomer.id,
      });

      expect(response.status).to.equal(403);

      const writerGrant = await PagePermission.qm.getOneByPageIdAndUserId(
        child.id,
        users.writer.id,
      );

      expect(
        (
          await api.reader.patch(`/page-permissions/${writerGrant.id}`, {
            canWrite: false,
          })
        ).status,
      ).to.equal(403);
    });

    it('does not let a page admin remove or demote the owner', async () => {
      const ownerGrantResponse = await api.pageAdmin.post(`/pages/${root.id}/permissions`, {
        userId: users.owner.id,
        canRead: true,
      });

      expect(ownerGrantResponse.status).to.equal(422);

      const transferResponse = await api.pageAdmin.patch(`/pages/${root.id}`, {
        ownerUserId: users.pageAdmin.id,
      });

      expect(transferResponse.status).to.equal(403);
      expect((await Page.qm.getOneById(root.id)).ownerUserId).to.equal(users.owner.id);
    });

    it('rejects a second grant for the same user', async () => {
      const response = await api.owner.post(`/pages/${root.id}/permissions`, {
        userId: users.reader.id,
      });

      expect(response.status).to.equal(409);
    });

    it('lets a user leave a page', async () => {
      const leaveRoot = await createPage('owner', { name: 'Leave root' });
      const leaveGrant = await grant('owner', leaveRoot, users.newcomer, {
        canRead: true,
      });

      expect((await api.newcomer.get(`/pages/${leaveRoot.id}`)).status).to.equal(200);
      expect((await api.newcomer.delete(`/page-permissions/${leaveGrant.id}`)).status).to.equal(
        200,
      );

      expect((await api.newcomer.get(`/pages/${leaveRoot.id}`)).status).to.equal(404);
    });

    it('fans out access gains and losses over the sockets', async () => {
      const fanOutRoot = await createPage('owner', { name: 'Fan-out root' });
      const fanOutChild = await createPage('owner', {
        name: 'Fan-out child',
        parentId: fanOutRoot.id,
      });

      const originalBroadcast = sails.helpers.pages.broadcast;
      const sent = [];

      sails.helpers.pages.broadcast = {
        with: async ({ userIds, messages }) => {
          userIds.forEach((userId) => {
            messages.forEach(({ event, data }) => {
              sent.push({ userId, event, id: data.item.id });
            });
          });
        },
      };

      const eventsOf = (user) =>
        sent.filter(({ userId }) => userId === user.id).map(({ event, id }) => [event, id]);

      try {
        const fanOutGrant = await grant('owner', fanOutRoot, users.newcomer, { canRead: true });

        expect(eventsOf(users.newcomer)).to.deep.equal([
          ['pageCreate', fanOutRoot.id],
          ['pageCreate', fanOutChild.id],
          ['pagePermissionCreate', fanOutGrant.id],
        ]);

        expect(eventsOf(users.owner)).to.deep.equal([['pagePermissionCreate', fanOutGrant.id]]);
        expect(eventsOf(users.stranger)).to.deep.equal([]);

        sent.length = 0;

        await api.owner.delete(`/page-permissions/${fanOutGrant.id}`);

        expect(eventsOf(users.newcomer)).to.deep.equal([
          ['pagePermissionDelete', fanOutGrant.id],
          ['pageDelete', fanOutChild.id],
          ['pageDelete', fanOutRoot.id],
        ]);
      } finally {
        sails.helpers.pages.broadcast = originalBroadcast;
      }
    });

    it('transfers the ownership', async () => {
      const transferRoot = await createPage('owner', { name: 'Transfer root' });
      const transferChild = await createPage('owner', {
        name: 'Transfer child',
        parentId: transferRoot.id,
      });

      const response = await api.owner.patch(`/pages/${transferRoot.id}`, {
        ownerUserId: users.newcomer.id,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.ownerUserId).to.equal(users.newcomer.id);

      expect(await getPermissions(response.body.item, 'newcomer')).to.deep.equal({
        ...ALL,
        isOwner: true,
      });

      // The previous owner still owns the child only
      expect((await api.owner.get(`/pages/${transferRoot.id}`)).status).to.equal(404);
      expect((await api.owner.get(`/pages/${transferChild.id}`)).status).to.equal(200);

      // A project manager can transfer it too
      const managerResponse = await api.manager.patch(`/pages/${transferRoot.id}`, {
        ownerUserId: users.owner.id,
      });

      expect(managerResponse.status).to.equal(200);
      expect((await api.owner.get(`/pages/${transferRoot.id}`)).status).to.equal(200);

      // Unknown user
      const unknownResponse = await api.owner.patch(`/pages/${transferRoot.id}`, {
        ownerUserId: '1',
      });

      expect(unknownResponse.status).to.equal(404);
    });

    it('gives a project manager every right', async () => {
      expect(await getPermissions(grandchild, 'manager')).to.deep.equal({
        ...ALL,
        isOwner: false,
      });

      const managerPage = await createPage('owner', {
        name: 'For manager',
        parentId: child.id,
      });

      expect(
        (
          await api.manager.patch(`/pages/${managerPage.id}`, {
            name: 'By manager',
          })
        ).status,
      ).to.equal(200);

      expect(
        (
          await api.manager.post(`/pages/${managerPage.id}/permissions`, {
            userId: users.newcomer.id,
          })
        ).status,
      ).to.equal(200);

      expect((await api.manager.delete(`/pages/${managerPage.id}`)).status).to.equal(200);
    });

    it('lets an instance admin see and do everything in a private project', async () => {
      expect(await sails.helpers.users.isProjectManager(users.admin.id, project.id)).to.equal(
        false,
      );

      expect(await getPermissions(grandchild, 'admin')).to.deep.equal({
        ...ALL,
        isOwner: false,
      });

      const listResponse = await api.admin.get('/pages');

      expect(listResponse.body.items.map(({ id }) => id)).to.include.members([
        root.id,
        child.id,
        grandchild.id,
      ]);

      expect(listResponse.body.included.projects.map(({ id }) => id)).to.include(project.id);

      expect((await api.admin.get(`/pages/${root.id}`)).status).to.equal(200);
      expect((await api.admin.patch(`/pages/${root.id}`, { name: 'By admin' })).status).to.equal(
        200,
      );

      const adminPage = await createPage('admin', { name: 'Admin root' });
      expect((await api.admin.delete(`/pages/${adminPage.id}`)).status).to.equal(200);
    });

    it('lists the projects where the user can create root pages', async () => {
      const response = await api.newcomer.get('/pages');

      expect(response.body.included.projects.map(({ id }) => id)).to.include(project.id);
    });

    it('lets a reader duplicate only where they can create', async () => {
      expect((await api.reader.post(`/pages/${grandchild.id}/duplicate`)).status).to.equal(403);

      const response = await api.writer.post(`/pages/${grandchild.id}/duplicate`);

      expect(response.status).to.equal(200);
      expect(response.body.item.ownerUserId).to.equal(users.writer.id);
    });
  });
});
