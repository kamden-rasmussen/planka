/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /pages:
 *   get:
 *     summary: Get all accessible pages
 *     description: Retrieves every page the current user can access, across all projects. Admins and project managers can access all pages of their projects, other users the page trees they are members of.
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
 *                     - pageMemberships
 *                     - projects
 *                     - projectManagers
 *                     - users
 *                   properties:
 *                     pageMemberships:
 *                       type: array
 *                       description: Memberships of the accessible root pages
 *                       items:
 *                         $ref: '#/components/schemas/PageMembership'
 *                     projects:
 *                       type: array
 *                       description: Projects of the accessible pages, plus the projects where the current user can create root pages
 *                       items:
 *                         $ref: '#/components/schemas/Project'
 *                     projectManagers:
 *                       type: array
 *                       description: Managers of the included projects
 *                       items:
 *                         $ref: '#/components/schemas/ProjectManager'
 *                     users:
 *                       type: array
 *                       description: Users referenced by the page memberships, page creators/updaters and project managers
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */

module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const managerProjectIds = await sails.helpers.users.getManagerProjectIds(currentUser.id);
    const isAdmin = currentUser.role === User.Roles.ADMIN;

    let pages;
    if (isAdmin) {
      pages = await Page.qm.getAll();
    } else {
      const managerPages = await Page.qm.getByProjectIds(managerProjectIds);

      const memberships = await PageMembership.qm.getByUserId(currentUser.id);
      const memberRootPages = (
        await Page.qm.getByIds(sails.helpers.utils.mapRecords(memberships, 'pageId'))
      ).filter((page) => !managerProjectIds.includes(page.projectId));

      const memberDescendants = await Page.qm.getDescendantsByIds(
        sails.helpers.utils.mapRecords(memberRootPages),
      );

      pages = _.sortBy(
        _.uniqBy([...managerPages, ...memberRootPages, ...memberDescendants], 'id'),
        ['position', 'id'],
      );
    }

    const rootPageIds = sails.helpers.utils.mapRecords(
      pages.filter((page) => !page.parentId),
      'id',
    );

    const pageMemberships = await PageMembership.qm.getByPageIds(rootPageIds);

    let projectIds = _.union(
      sails.helpers.utils.mapRecords(pages, 'projectId', true),
      managerProjectIds,
    );

    if (isAdmin) {
      const sharedProjects = await Project.qm.getShared();
      projectIds = _.union(projectIds, sails.helpers.utils.mapRecords(sharedProjects));
    }

    const projects = await Project.qm.getByIds(projectIds);
    const projectManagers = await ProjectManager.qm.getByProjectIds(projectIds);

    const userIds = _.union(
      sails.helpers.utils.mapRecords(pageMemberships, 'userId'),
      sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      sails.helpers.utils.mapRecords(pages, 'createdById', true, true),
      sails.helpers.utils.mapRecords(pages, 'updatedById', true, true),
    );

    const users = await User.qm.getByIds(userIds);

    return {
      items: pages,
      included: {
        pageMemberships,
        projects,
        projectManagers,
        users: sails.helpers.users.presentMany(users, currentUser),
      },
    };
  },
};
