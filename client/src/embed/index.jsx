/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { ThemeProvider, ToasterProvider } from '@gravity-ui/uikit';
// eslint-disable-next-line import/no-unresolved
import { toaster } from '@gravity-ui/uikit/toaster-singleton';

import Embed from './Embed';

import '@diplodoc/cut-extension/runtime/styles.css'; // eslint-disable-line import/no-unresolved

// The global styles (uikit, popups) are the app's, loaded by the entry
export default ({ root, store, runSaga, bridge, pageId }) => {
  root.render(
    <Provider store={store}>
      {/* Nothing navigates: links of the reused components stay inside */}
      <MemoryRouter>
        <ThemeProvider theme="system">
          <ToasterProvider toaster={toaster}>
            <Embed pageId={pageId} bridge={bridge} runSaga={runSaga} />
          </ToasterProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  );
};
