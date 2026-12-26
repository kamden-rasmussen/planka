/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages:
 *   get:
 *     summary: Get all accessible pages
 *     description: Retrieves every page the current user can read, across all projects. Admins can read every page, project managers every page of their projects, other users the pages they own or are granted (with their sub-pages).
 *     tags:
 *       - Pages
 *     operationId: getPages
 *     responses:
 *       200:
 *         description: Pages retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - items
 *                 - included
 *               properties:
 *                 items:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Page'
 *                 included:
 *                   type: object
 *                   required:
 *                     - pagePermissions
 *                     - projects
 *                     - projectManagers
 *                     - boards
 *                     - users
 *                   properties:
 *                     boardMembersCanReadPages:
 *                       type: boolean
 *                       description: Instance setting, whether board members can read the pages filed under their board
 *                     pagePermissions:
 *                       type: array
 *                       description: Permissions granted on the readable pages
 *                       items:
 *                         $ref: '#/components/schemas/PagePermission'
 *                     projects:
 *                       type: array
 *                       description: Projects of the readable pages, plus the projects where the current user can create root pages (managed projects and projects with a board the user is a member of)
 *                       items:
 *                         $ref: '#/components/schemas/Project'
 *                     projectManagers:
 *                       type: array
 *                       description: Managers of the included projects
 *                       items:
 *                         $ref: '#/components/schemas/ProjectManager'
 *                     boards:
 *                       type: array
 *                       description: Boards the user can see (boards of managed and, for admins, shared projects, and boards the user is a member of), including the boards of the projects where the current user can create root pages
 *                       items:
 *                         $ref: '#/components/schemas/Board'
 *                     memberBoardIds:
 *                       type: array
 *                       description: IDs of the boards the current user is a member of
 *                       items:
 *                         type: string
 *                     boardMembers:
 *                       type: object
 *                       description: IDs of the members of each of those boards, by board ID (who gets access to a page that lets its board members edit it)
 *                       additionalProperties:
 *                         type: array
 *                         items:
 *                           type: string
 *                     users:
 *                       type: array
 *                       description: Users referenced by the page permissions, page owners/creators/updaters, project managers and board members
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

const { getGrantRights } = require('../../../utils/page-permissions');

module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const config = await Config.qm.getOneMain();

    const managerProjectIds = await sails.helpers.users.getManagerProjectIds(currentUser.id);
    const isAdmin = currentUser.role === User.Roles.ADMIN;

    let pages;
    if (isAdmin) {
      pages = await Page.qm.getAll();
    } else {
      const managerPages = await Page.qm.getByProjectIds(managerProjectIds);

      // Pages owned or granted (with read access) in other projects, and their descendants
      const ownedPages = await Page.qm.getByOwnerUserId(currentUser.id);
      const grants = (await PagePermission.qm.getByUserId(currentUser.id)).filter(
        (grant) => getGrantRights(grant).canRead,
      );

      const grantedPages = await Page.qm.getByIds(sails.helpers.utils.mapRecords(grants, 'pageId'));

      // Root pages filed under the user's boards, when board members can read pages
      const boardIds = await sails.helpers.pages.getReadableBoardIds(currentUser.id);
      const boardPages = boardIds ? await Page.qm.getRootsByBoardIds(boardIds) : [];

      // Root pages that let the members of their board edit them
      const memberships = await BoardMembership.qm.getByUserId(currentUser.id);

      const boardWritePages = await Page.qm.getRootsByBoardIds(
        sails.helpers.utils.mapRecords(memberships, 'boardId'),
        { boardMembersCanWrite: true },
      );

      const topPages = [...ownedPages, ...grantedPages, ...boardPages, ...boardWritePages].filter(
        (page) => !managerProjectIds.includes(page.projectId),
      );

      const descendants = await Page.qm.getDescendantsByIds(
        _.uniq(sails.helpers.utils.mapRecords(topPages)),
      );

      pages = _.sortBy(_.uniqBy([...managerPages, ...topPages, ...descendants], 'id'), [
        'position',
        'id',
      ]);
    }

    const pagePermissions = await PagePermission.qm.getByPageIds(
      sails.helpers.utils.mapRecords(pages),
    );

    const boardMemberships = await BoardMembership.qm.getByUserId(currentUser.id);

    let projectIds = _.union(
      sails.helpers.utils.mapRecords(pages, 'projectId', true),
      managerProjectIds,
      sails.helpers.utils.mapRecords(boardMemberships, 'projectId', true),
    );

    if (isAdmin) {
      const sharedProjects = await Project.qm.getShared();
      projectIds = _.union(projectIds, sails.helpers.utils.mapRecords(sharedProjects));
    }

    const projects = await Project.qm.getByIds(projectIds);
    const projectManagers = await ProjectManager.qm.getByProjectIds(projectIds);

    // Boards the user can see, as in the projects list: every board of managed (and, for admins,
    // shared) projects and the boards the user is a member of
    const fullyVisibleProjectIds = [...managerProjectIds];

    if (isAdmin) {
      const sharedProjects = await Project.qm.getShared();
      fullyVisibleProjectIds.push(...sails.helpers.utils.mapRecords(sharedProjects));
    }

    const visibleBoards = await Board.qm.getByProjectIds(fullyVisibleProjectIds);

    const membershipBoards = await Board.qm.getByIds(
      sails.helpers.utils.mapRecords(boardMemberships, 'boardId'),
    );

    // Only the boards the user can see. A page filed under any other board is listed without it
    // (the client groups it under "General").
    const boards = _.sortBy(_.uniqBy([...visibleBoards, ...membershipBoards], 'id'), [
      'position',
      'id',
    ]);

    // Who is on each of those boards: the people who get access to a page filed under it that
    // lets its board members edit it
    const allBoardMemberships = await BoardMembership.qm.getByBoardIds(
      sails.helpers.utils.mapRecords(boards),
    );

    const boardMembers = {};

    allBoardMemberships.forEach((boardMembership) => {
      (boardMembers[boardMembership.boardId] || (boardMembers[boardMembership.boardId] = [])).push(
        boardMembership.userId,
      );
    });

    const userIds = _.union(
      sails.helpers.utils.mapRecords(pagePermissions, 'userId'),
      sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      sails.helpers.utils.mapRecords(allBoardMemberships, 'userId'),
      sails.helpers.utils.mapRecords(pages, 'ownerUserId', true, true),
      sails.helpers.utils.mapRecords(pages, 'createdById', true, true),
      sails.helpers.utils.mapRecords(pages, 'updatedById', true, true),
    );

    const users = await User.qm.getByIds(userIds);

    return {
      items: pages,
      included: {
        boardMembersCanReadPages: !!(config && config.boardMembersCanReadPages),
        // The boards the current user is a member of (their members can edit some pages)
        memberBoardIds: sails.helpers.utils.mapRecords(boardMemberships, 'boardId'),
        // User ids by board id
        boardMembers,
        pagePermissions,
        projects,
        projectManagers,
        boards,
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
