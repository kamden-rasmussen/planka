/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /sheets:
 *   get:
 *     summary: Get all accessible sheets
 *     description: Retrieves every sheet the current user can read, across all projects. Admins can read every sheet, project managers every sheet of their projects, other users the sheets they own or are granted.
 *     tags:
 *       - Sheets
 *     operationId: getSheets
 *     responses:
 *       200:
 *         description: Sheets retrieved successfully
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
 *                     $ref: '#/components/schemas/Sheet'
 *                 included:
 *                   type: object
 *                   required:
 *                     - sheetPermissions
 *                     - projects
 *                     - projectManagers
 *                     - boards
 *                     - users
 *                   properties:
 *                     boardMembersCanReadPages:
 *                       type: boolean
 *                       description: Instance setting, whether board members can read the sheets filed under their board
 *                     sheetPermissions:
 *                       type: array
 *                       description: Permissions granted on the readable sheets
 *                       items:
 *                         $ref: '#/components/schemas/SheetPermission'
 *                     projects:
 *                       type: array
 *                       description: Projects of the readable sheets, plus the projects where the current user can create sheets (managed projects and projects with a board the user is a member of)
 *                       items:
 *                         $ref: '#/components/schemas/Project'
 *                     projectManagers:
 *                       type: array
 *                       description: Managers of the included projects
 *                       items:
 *                         $ref: '#/components/schemas/ProjectManager'
 *                     boards:
 *                       type: array
 *                       description: Boards the user can see (boards of managed and, for admins, shared projects, and boards the user is a member of), including the boards of the projects where the current user can create sheets
 *                       items:
 *                         $ref: '#/components/schemas/Board'
 *                     users:
 *                       type: array
 *                       description: Users referenced by the sheet permissions, sheet owners/creators/updaters and project managers
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

const { getGrantRights } = require('../../../utils/object-permissions');

module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const config = await Config.qm.getOneMain();

    const managerProjectIds = await sails.helpers.users.getManagerProjectIds(currentUser.id);
    const isAdmin = currentUser.role === User.Roles.ADMIN;

    let sheets;
    if (isAdmin) {
      sheets = await Sheet.qm.getAll();
    } else {
      const managerSheets = await Sheet.qm.getByProjectIds(managerProjectIds);

      // Sheets owned or granted (with read access) in other projects
      const ownedSheets = await Sheet.qm.getByOwnerUserId(currentUser.id);
      const grants = (await SheetPermission.qm.getByUserId(currentUser.id)).filter(
        (grant) => getGrantRights(grant).canRead,
      );

      const grantedSheets = await Sheet.qm.getByIds(
        sails.helpers.utils.mapRecords(grants, 'sheetId'),
      );

      // Sheets filed under the user's boards, when board members can read sheets
      const boardIds = await sails.helpers.sheets.getReadableBoardIds(currentUser.id);
      const boardSheets = boardIds ? await Sheet.qm.getByBoardIds(boardIds) : [];

      // Sheets that let the members of their board edit them
      const memberships = await BoardMembership.qm.getByUserId(currentUser.id);

      const boardWriteSheets = await Sheet.qm.getByBoardIds(
        sails.helpers.utils.mapRecords(memberships, 'boardId'),
        { boardMembersCanWrite: true },
      );

      const topSheets = [
        ...ownedSheets,
        ...grantedSheets,
        ...boardSheets,
        ...boardWriteSheets,
      ].filter((sheet) => !managerProjectIds.includes(sheet.projectId));

      // And their tabs
      const tabs = await Sheet.qm.getByParentIds(
        sails.helpers.utils.mapRecords(topSheets.filter((sheet) => !sheet.isTab)),
      );

      sheets = _.sortBy(_.uniqBy([...managerSheets, ...topSheets, ...tabs], 'id'), [
        'position',
        'id',
      ]);
    }

    const sheetPermissions = await SheetPermission.qm.getBySheetIds(
      sails.helpers.utils.mapRecords(sheets),
    );

    const boardMemberships = await BoardMembership.qm.getByUserId(currentUser.id);

    let projectIds = _.union(
      sails.helpers.utils.mapRecords(sheets, 'projectId', true),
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

    // Only the boards the user can see. A sheet filed under any other board is listed without it
    // (the client groups it under "General").
    const boards = _.sortBy(_.uniqBy([...visibleBoards, ...membershipBoards], 'id'), [
      'position',
      'id',
    ]);

    // Who is on each of those boards: the people who get access to a sheet filed under it that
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
      sails.helpers.utils.mapRecords(sheetPermissions, 'userId'),
      sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      sails.helpers.utils.mapRecords(allBoardMemberships, 'userId'),
      sails.helpers.utils.mapRecords(sheets, 'ownerUserId', true, true),
      sails.helpers.utils.mapRecords(sheets, 'createdById', true, true),
      sails.helpers.utils.mapRecords(sheets, 'updatedById', true, true),
    );

    const users = await User.qm.getByIds(userIds);

    return {
      items: sheets,
      included: {
        boardMembersCanReadPages: !!(config && config.boardMembersCanReadPages),
        // The boards the current user is a member of (their members can edit some sheets)
        memberBoardIds: sails.helpers.utils.mapRecords(boardMemberships, 'boardId'),
        // User ids by board id
        boardMembers,
        sheetPermissions,
        projects,
        projectManagers,
        boards,
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
