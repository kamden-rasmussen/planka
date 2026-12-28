/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Imported first by the entry: on the embed route, takes the app's credential and says hello
 * before anything else runs. Does nothing anywhere else.
 */

import Config from '../constants/Config';
import { createBridge, PROTOCOL } from './bridge';
import { takeCredential } from './credential';
import { installContentSecurityPolicy } from './csp';
import { getEmbedPageId, isEmbedPath } from './paths';

export const isEmbed = isEmbedPath(window.location.pathname, Config.BASE_PATH);
export const embedPageId = getEmbedPageId(window.location.pathname, Config.BASE_PATH);
export const bridge = createBridge(window);

if (isEmbed) {
  installContentSecurityPolicy(window);
  takeCredential(window);
  window.plankaEmbed = { receive: bridge.receive };
  bridge.post({ type: 'hello', protocol: PROTOCOL });
}
