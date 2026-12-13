/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * edit-notifications hook
 *
 * @description :: Periodically ends the idle editing sessions of pages and sheets and sends their
 *                 notifications (see utils/edit-notifications.js). Not run in tests, which sweep
 *                 explicitly.
 */

const editNotifications = require('../../../utils/edit-notifications');

module.exports = function defineEditNotificationsHook(sails) {
  return {
    async initialize() {
      sails.log.info('Initializing custom hook (`edit-notifications`)');

      if (sails.config.environment !== 'test') {
        sails.on('lifted', editNotifications.start);
        sails.on('lower', editNotifications.stop);
      }
    },
  };
};
