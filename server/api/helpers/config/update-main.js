/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

module.exports = {
  inputs: {
    values: {
      type: 'json',
      required: true,
    },
    actorUser: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const { values } = inputs;

    const prevConfig = await Config.qm.getOneMain();

    const isBoardReadChanged =
      !_.isUndefined(values.boardMembersCanReadPages) &&
      !!values.boardMembersCanReadPages !== !!prevConfig.boardMembersCanReadPages;

    let config;

    if (isBoardReadChanged) {
      // Toggling changes who can read the pages filed under boards: users who gain or lose access
      // get `pageCreate` or `pageDelete` for them (per-user diffs of the projects with such pages)
      const pages = await Page.qm.getAll();
      const sheets = await Sheet.qm.getAll();
      const projectIds = _.uniq(
        [...pages, ...sheets].filter((record) => record.boardId).map((record) => record.projectId),
      );

      config = await sails.helpers.pages.trackBoardAccess.with({
        projectIds,
        force: true,
        run: async () => {
          const updatedConfig = await Config.qm.updateOneMain(values);

          // Before the diffs, so that clients compute the permissions of the new pages right
          const userIds = await sails.helpers.users.getAllActiveIds(Object.values(User.Roles));

          userIds.forEach((userId) => {
            sails.sockets.broadcast(`user:${userId}`, 'pagesSettingUpdate', {
              item: {
                boardMembersCanReadPages: !!updatedConfig.boardMembersCanReadPages,
              },
            });
          });

          return updatedConfig;
        },
      });
    } else {
      config = await Config.qm.updateOneMain(values);
    }

    const configRelatedUserIds = await sails.helpers.users.getAllActiveIds(User.Roles.ADMIN);

    configRelatedUserIds.forEach((userId) => {
      sails.sockets.broadcast(
        `user:${userId}`,
        'configUpdate',
        {
          item: sails.helpers.config.presentOne(config),
        },
        inputs.request,
      );
    });

    const webhooks = await Webhook.qm.getAll();

    // TODO: with prevData?
    sails.helpers.utils.sendWebhooks.with({
      webhooks,
      event: Webhook.Events.CONFIG_UPDATE,
      buildData: () => ({
        item: sails.helpers.config.presentOne(config),
      }),
      user: inputs.actorUser,
    });

    return config;
  },
};
