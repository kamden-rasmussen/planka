/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import socket from './socket';

const searchCardReferences = (data, headers) => socket.get('/card-references', data, headers);

export default {
  searchCardReferences,
};
