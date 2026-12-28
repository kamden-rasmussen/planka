/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import ReactDOM from 'react-dom/client';

// Before the store: on the embed route it takes the app's credential and says hello
import { bridge, embedPageId, isEmbed } from './embed/boot';
import store, { runRootSaga, runSaga } from './store';
import history from './history';
import Root from './components/common/Root';

import './i18n';
import { installLinkGuard } from './utils/safe-links';

// Only web, mail and relative links, in the app and in the embedded page
installLinkGuard(document);

const root = ReactDOM.createRoot(document.getElementById('root'));

if (isEmbed) {
  // The page editor alone, for the app's WebView: nothing else of the app is started
  import('./embed').then(({ default: startEmbed }) => {
    startEmbed({ root, store, runSaga, bridge, pageId: embedPageId });
  });
} else {
  runRootSaga();
  root.render(React.createElement(Root, { store, history }));
}
