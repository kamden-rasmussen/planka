const { expect } = require('chai');

const {
  createUser,
  createProject,
  createBoard,
  addBoardMember,
  makeApi,
} = require('../../fixtures');

describe('Page comments (controllers)', () => {
  const users = {};
  const api = {};
  let page;

  const comment = (as, values) =>
    api[as].post(`/pages/${page.id}/comments`, {
      body: 'Looks off',
      quotedText: 'teh',
      anchor: { from: 'a', to: 'b' },
      ...values,
    });

  before(async () => {
    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['manager', 'owner', 'commenter', 'otherCommenter', 'reader', 'editor']) {
      // eslint-disable-next-line no-await-in-loop
      const { user, accessToken } = await createUser({ role: User.Roles.BOARD_USER, name: key });

      users[key] = user;
      api[key] = makeApi(accessToken);
    }

    const project = await createProject(users.manager, { name: 'Comments project' });
    const board = await createBoard(project, users.manager);

    // eslint-disable-next-line no-restricted-syntax
    for (const key of ['owner', 'commenter', 'otherCommenter', 'reader', 'editor']) {
      // eslint-disable-next-line no-await-in-loop
      await addBoardMember(board, users[key]);
    }

    page = (await api.owner.post(`/projects/${project.id}/pages`, { position: 65536, name: 'P' }))
      .body.item;

    const grant = (key, rights) =>
      api.owner.post(`/pages/${page.id}/permissions`, { userId: users[key].id, ...rights });

    await grant('commenter', { canComment: true });
    await grant('otherCommenter', { canComment: true });
    await grant('reader', { canRead: true });
    await grant('editor', { canWrite: true });
  });

  describe('the comment right', () => {
    it('is implied by write and implies read', async () => {
      const response = await api.owner.post(`/pages/${page.id}/permissions`, {
        userId: users.manager.id,
        canComment: true,
        canRead: false,
      });

      expect(response.body.item).to.include({ canRead: true, canComment: true, canWrite: false });

      const editor = await PagePermission.qm.getOneByPageIdAndUserId(page.id, users.editor.id);

      expect(editor).to.include({ canComment: true, canWrite: true });
    });

    it('is cleared together with write in the effective permissions', async () => {
      const permissions = await sails.helpers.pages.getPermissions.with({
        page,
        user: users.reader,
      });

      expect(permissions).to.include({ canRead: true, canComment: false, canWrite: false });
    });
  });

  describe('creating', () => {
    it('is allowed to a commenter, an editor and the owner', async () => {
      // eslint-disable-next-line no-restricted-syntax
      for (const key of ['commenter', 'editor', 'owner']) {
        // eslint-disable-next-line no-await-in-loop
        const response = await comment(key);

        expect(response.status, JSON.stringify(response.body)).to.equal(200);
        expect(response.body.item).to.include({ userId: users[key].id, status: 'open' });
      }
    });

    it('is denied to a reader', async () => {
      expect((await comment('reader')).status).to.equal(403);
    });

    it('is not found for a user who cannot read the page', async () => {
      const { accessToken } = await createUser({ role: User.Roles.BOARD_USER, name: 'nobody' });

      const response = await makeApi(accessToken).post(`/pages/${page.id}/comments`, {
        body: 'hi',
        anchor: {},
      });

      expect(response.status).to.equal(404);
    });

    it('needs an anchor, and quoted text for a suggestion', async () => {
      expect((await comment('commenter', { anchor: undefined })).status).to.equal(422);
      expect(
        (await comment('commenter', { quotedText: undefined, suggestedText: 'the' })).status,
      ).to.equal(422);
      expect((await comment('commenter', { body: '   ' })).status).to.equal(422);
    });

    it('lets a suggested change come without a note', async () => {
      const response = await comment('commenter', { body: '', suggestedText: 'the' });

      expect(response.status, JSON.stringify(response.body)).to.equal(200);
      expect(response.body.item.body).to.equal('');
    });

    it('stores a suggested change', async () => {
      const response = await comment('commenter', { suggestedText: 'the' });

      expect(response.status).to.equal(200);
      expect(response.body.item).to.include({ quotedText: 'teh', suggestedText: 'the' });
    });

    it('stores a reply to a top-level comment only', async () => {
      const parent = (await comment('commenter')).body.item;
      const reply = await api.otherCommenter.post(`/pages/${page.id}/comments`, {
        parentId: parent.id,
        body: 'Agreed',
      });

      expect(reply.status).to.equal(200);
      expect(reply.body.item.parentId).to.equal(parent.id);
      expect(reply.body.item.anchor).to.equal(null);

      const nested = await api.otherCommenter.post(`/pages/${page.id}/comments`, {
        parentId: reply.body.item.id,
        body: 'Nested',
      });

      expect(nested.status).to.equal(404);
    });
  });

  describe('listing', () => {
    it('is allowed to a reader and includes the authors', async () => {
      const response = await api.reader.get(`/pages/${page.id}/comments`);

      expect(response.status).to.equal(200);
      expect(response.body.items.length).to.be.greaterThan(0);
      expect(response.body.included.users.map((user) => user.id)).to.include(users.commenter.id);
    });
  });

  describe('updating', () => {
    let suggestion;

    before(async () => {
      suggestion = (await comment('commenter', { suggestedText: 'the' })).body.item;
    });

    it('lets only the author edit the text', async () => {
      expect(
        (await api.otherCommenter.patch(`/page-comments/${suggestion.id}`, { body: 'x' })).status,
      ).to.equal(403);
      expect(
        (await api.editor.patch(`/page-comments/${suggestion.id}`, { body: 'x' })).status,
      ).to.equal(403);

      const response = await api.commenter.patch(`/page-comments/${suggestion.id}`, {
        body: 'Typo!',
      });

      expect(response.status).to.equal(200);
      expect(response.body.item.body).to.equal('Typo!');
    });

    it('lets only editors and above change the status', async () => {
      expect(
        (await api.commenter.patch(`/page-comments/${suggestion.id}`, { status: 'resolved' }))
          .status,
      ).to.equal(403);

      const resolved = await api.editor.patch(`/page-comments/${suggestion.id}`, {
        status: 'applied',
      });

      expect(resolved.status).to.equal(200);
      expect(resolved.body.item).to.include({ status: 'applied', resolvedById: users.editor.id });

      const reopened = await api.owner.patch(`/page-comments/${suggestion.id}`, {
        status: 'open',
      });

      expect(reopened.body.item).to.include({ status: 'open', resolvedById: null });
    });

    it('applies or rejects only suggestions, and resolves only top-level comments', async () => {
      const plain = (await comment('commenter')).body.item;

      expect(
        (await api.editor.patch(`/page-comments/${plain.id}`, { status: 'applied' })).status,
      ).to.equal(422);

      const reply = (
        await api.commenter.post(`/pages/${page.id}/comments`, { parentId: plain.id, body: 'r' })
      ).body.item;

      expect(
        (await api.editor.patch(`/page-comments/${reply.id}`, { status: 'resolved' })).status,
      ).to.equal(422);
    });
  });

  describe('deleting', () => {
    it('lets an author delete their own comment, and editors any, with the replies', async () => {
      const parent = (await comment('commenter')).body.item;
      const reply = (
        await api.otherCommenter.post(`/pages/${page.id}/comments`, {
          parentId: parent.id,
          body: 'r',
        })
      ).body.item;

      expect((await api.otherCommenter.delete(`/page-comments/${parent.id}`)).status).to.equal(403);
      expect((await api.commenter.delete(`/page-comments/${parent.id}`)).status).to.equal(200);
      expect(await PageComment.qm.getOneById(reply.id)).to.equal(undefined);

      const another = (await comment('commenter')).body.item;

      expect((await api.editor.delete(`/page-comments/${another.id}`)).status).to.equal(200);
    });

    it('is done together with the page', async () => {
      const response = await api.owner.delete(`/pages/${page.id}`);

      expect(response.status).to.equal(200);
      expect(await PageComment.qm.getByPageId(page.id)).to.have.length(0);
    });
  });
});
