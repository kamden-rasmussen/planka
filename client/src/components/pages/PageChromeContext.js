/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import React from 'react';

/*
 * Lets the editor session (which renders the presence avatars and knows about local edits)
 * reach into the page's top bar: `presenceNode` is the element the avatars are portaled into,
 * `onSaveStateChange('saving' | 'saved')` reports the save indicator. `popupNode` (the embedded
 * page) is where popups are rendered so that the scrolling editor area does not clip them.
 */
export default React.createContext({
  presenceNode: null,
  popupNode: null,
  onSaveStateChange: () => {},
});
