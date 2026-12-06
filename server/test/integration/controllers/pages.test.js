const { expect } = require('chai');

const { createUser, createProject, makeApi } = require('../../fixtures');

describe('Pages (controllers)', () => {
  const users = {};
  const api = {};
  let project;
  let otherProject;

  const createPage = async (as, values, projectId = project.id) => {
    const response = await api[as].post(`/projects/${projectId}/pages`, {
      position: 65536,
      ...values,
    });

    expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.item;
  };

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const [key, role] of [
      ['admin', User.Roles.ADMIN],
      ['manager', User.Roles.BOARD_USER],
      ['editor', User.Roles.BOARD_USER],
      ['viewer', User.Roles.BOARD_USER],
      ['stranger', User.Roles.BOARD_USER],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    project = await createProject(users.manager, { name: 'Pages project' });
    otherProject = await createProject(users.manager, {
      name: 'Other project',
    });
  });

  describe('CRUD', () => {
    let rootPage;

    it('creates a root page owned by the creator', async () => {
      const response = await api.manager.post(`/projects/${project.id}/pages`, {
        position: 65536,
        name: 'Handbook',
        content: '# Hello',
      });

      expect(response.status).to.equal(200);

      rootPage = response.body.item;

      expect(rootPage).to.include({
        projectId: project.id,
        parentId: null,
        name: 'Handbook',
        content: '# Hello',
        ownerUserId: users.manager.id,
        createdById: users.manager.id,
        updatedById: users.manager.id,
      });

      expect(await PagePermission.qm.getByPageId(rootPage.id)).to.have.lengthOf(0);
    });

    it('reads a page', async () => {
      const response = await api.manager.get(`/pages/${rootPage.id}`);

      expect(response.status).to.equal(200);
      expect(response.body.item.id).to.equal(rootPage.id);
      expect(response.body.included.pagePermissions).to.deep.equal([]);
      expect(response.body.included.users.map(({ id }) => id)).to.include(users.manager.id);
    });

    it('lists accessible pages', async () => {
      const response = await api.manager.get('/pages');

      expect(response.status).to.equal(200);
      expect(response.body.items.map(({ id }) => id)).to.include(rootPage.id);
      expect(response.body.included.projects.map(({ id }) => id)).to.include(project.id);
      expect(response.body.included.pagePermissions).to.be.an('array');
    });

    it('updates a page', async () => {
      const response = await api.admin.patch(`/pages/${rootPage.id}`, {
        name: 'Handbook v2',
        content: 'Updated',
      });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({
        name: 'Handbook v2',
        content: 'Updated',
        updatedById: users.admin.id,
      });
    });

    it('rejects an empty name', async () => {
      const response = await api.manager.patch(`/pages/${rootPage.id}`, {
        name: '',
      });

      expect(response.status).to.equal(400);
    });

    it('deletes a page with its descendants and permissions', async () => {
      const child = await createPage('manager', {
        name: 'Child',
        parentId: rootPage.id,
      });
      const grandchild = await createPage('manager', {
        name: 'Grandchild',
        parentId: child.id,
      });

      await PagePermission.qm.createOne({
        pageId: child.id,
        userId: users.viewer.id,
        canRead: true,
      });

      const response = await api.manager.delete(`/pages/${rootPage.id}`);

      expect(response.status).to.equal(200);
      expect(response.body.item.id).to.equal(rootPage.id);

      expect(await Page.qm.getByIds([rootPage.id, child.id, grandchild.id])).to.have.lengthOf(0);
      expect(await PagePermission.qm.getByPageIds([rootPage.id, child.id])).to.have.lengthOf(0);

      const showResponse = await api.manager.get(`/pages/${grandchild.id}`);
      expect(showResponse.status).to.equal(404);
    });
  });

  describe('nesting', () => {
    let root;
    let a;
    let a1;
    let b;

    before(async () => {
      root = await createPage('manager', { name: 'Root' });
      a = await createPage('manager', {
        name: 'A',
        parentId: root.id,
        position: 65536,
      });
      b = await createPage('manager', {
        name: 'B',
        parentId: root.id,
        position: 131072,
      });
      a1 = await createPage('manager', { name: 'A1', parentId: a.id });
    });

    it('creates sub-pages', async () => {
      expect(a.parentId).to.equal(root.id);
      expect(a1.parentId).to.equal(a.id);
    });

    it('moves a page under another parent', async () => {
      const response = await api.manager.patch(`/pages/${b.id}`, {
        parentId: a1.id,
        position: 65536,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.parentId).to.equal(a1.id);
    });

    it('rejects a move into the page itself', async () => {
      const response = await api.manager.patch(`/pages/${a.id}`, {
        parentId: a.id,
      });

      expect(response.status).to.equal(422);
    });

    it('rejects a move into a descendant', async () => {
      const response = await api.manager.patch(`/pages/${a.id}`, {
        parentId: b.id, // b is now under a1, under a
      });

      expect(response.status).to.equal(422);
      expect((await Page.qm.getOneById(a.id)).parentId).to.equal(root.id);
    });

    it('rejects a parent from another project', async () => {
      const foreignRoot = await createPage('manager', { name: 'Foreign' }, otherProject.id);

      const response = await api.manager.patch(`/pages/${a.id}`, {
        parentId: foreignRoot.id,
      });

      expect(response.status).to.equal(404);
    });

    it('turns a sub-page into a root page', async () => {
      const response = await api.manager.patch(`/pages/${b.id}`, {
        parentId: null,
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.parentId).to.equal(null);
    });

    it('repositions siblings when positions collide', async () => {
      const first = await createPage('manager', {
        name: 'First',
        parentId: root.id,
        position: 1,
      });

      const second = await createPage('manager', {
        name: 'Second',
        parentId: root.id,
        position: 1,
      });

      const [firstAfter, secondAfter] = await Page.qm.getByIds([first.id, second.id]);
      expect(firstAfter.position).to.not.equal(secondAfter.position);
    });
  });

  describe('duplicate', () => {
    let root;
    let a;
    let next;
    let a1;
    let a1x;

    before(async () => {
      root = await createPage('manager', { name: 'Dup root' });
      a = await createPage('manager', {
        name: 'A',
        parentId: root.id,
        position: 65536,
        content: 'A content',
      });
      next = await createPage('manager', {
        name: 'Next',
        parentId: root.id,
        position: 131072,
      });
      a1 = await createPage('manager', {
        name: 'A1',
        parentId: a.id,
        content: 'A1 content',
      });
      a1x = await createPage('manager', { name: 'A1x', parentId: a1.id });
    });

    it('deep copies a subtree right after the original', async () => {
      const response = await api.manager.post(`/pages/${a.id}/duplicate`);

      expect(response.status).to.equal(200);

      const { item, included } = response.body;

      expect(item).to.include({
        parentId: root.id,
        name: 'A (copy)',
        content: 'A content',
      });

      expect(item.id).to.not.equal(a.id);
      expect(item.position).to.be.greaterThan(a.position);
      expect(item.position).to.be.lessThan(next.position);

      expect(included.pages).to.have.lengthOf(2);

      const [a1Copy, a1xCopy] = included.pages;

      expect(a1Copy).to.include({
        parentId: item.id,
        name: 'A1',
        content: 'A1 content',
      });
      expect(a1xCopy).to.include({ parentId: a1Copy.id, name: 'A1x' });
      expect([a1Copy.id, a1xCopy.id]).to.not.include.members([a1.id, a1x.id]);

      // Original untouched
      const descendants = await Page.qm.getDescendantsByIds(a.id);
      expect(descendants.map(({ id }) => id)).to.have.members([a1.id, a1x.id]);
    });

    it('uses the given name', async () => {
      const response = await api.manager.post(`/pages/${a1x.id}/duplicate`, {
        name: 'Custom',
      });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({
        name: 'Custom',
        parentId: a1.id,
      });
      expect(response.body.included.pages).to.have.lengthOf(0);
    });

    it('makes the duplicator the owner of the copies, without copying permissions', async () => {
      await PagePermission.qm.createOne({
        pageId: root.id,
        userId: users.viewer.id,
        canRead: true,
      });

      const response = await api.admin.post(`/pages/${root.id}/duplicate`);

      expect(response.status).to.equal(200);
      expect(response.body.item.parentId).to.equal(null);
      expect(response.body.item.ownerUserId).to.equal(users.admin.id);
      expect(response.body.included.pages.length).to.be.greaterThan(3);
      expect(
        response.body.included.pages.every(({ ownerUserId }) => ownerUserId === users.admin.id),
      ).to.equal(true);

      const copyIds = [response.body.item.id, ...response.body.included.pages.map(({ id }) => id)];
      expect(await PagePermission.qm.getByPageIds(copyIds)).to.have.lengthOf(0);
    });
  });

  describe('project delete cascade', () => {
    it('deletes the pages and permissions of the project', async () => {
      const cascadeProject = await createProject(users.manager, {
        name: 'Doomed',
      });

      const root = await createPage('manager', { name: 'Doomed root' }, cascadeProject.id);
      const child = await createPage(
        'manager',
        { name: 'Doomed child', parentId: root.id },
        cascadeProject.id,
      );

      await PagePermission.qm.createOne({
        pageId: child.id,
        userId: users.viewer.id,
        canRead: true,
      });

      const response = await api.manager.delete(`/projects/${cascadeProject.id}`);

      expect(response.status).to.equal(200);
      expect(await Page.qm.getByProjectId(cascadeProject.id)).to.have.lengthOf(0);
      expect(await Page.qm.getByIds([root.id, child.id])).to.have.lengthOf(0);
      expect(await PagePermission.qm.getByPageId(child.id)).to.have.lengthOf(0);
    });
  });

  describe('user delete cascade', () => {
    it('deletes the page permissions of the user and clears their ownership', async () => {
      const { user } = await createUser();
      const root = await createPage('manager', { name: 'User cascade root' });

      await PagePermission.qm.createOne({
        pageId: root.id,
        userId: user.id,
        canRead: true,
        canWrite: true,
      });

      const owned = await Page.qm.createOne({
        projectId: project.id,
        position: 65536,
        name: 'Owned by the deleted user',
        ownerUserId: user.id,
      });

      const response = await api.admin.delete(`/users/${user.id}`);

      expect(response.status).to.equal(200);
      expect(await PagePermission.qm.getByUserId(user.id)).to.have.lengthOf(0);
      expect((await Page.qm.getOneById(owned.id)).ownerUserId).to.equal(null);
    });
  });
});
