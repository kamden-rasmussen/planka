/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { createElement } from 'react';

/* eslint-disable import/no-unresolved */
import { full as fullPreset } from '@gravity-ui/markdown-editor/_/modules/toolbars/presets';
import { ActionName } from '@gravity-ui/markdown-editor/_/bundle/config/action-names';
import { getContextualToolbarsConfig } from '@gravity-ui/markdown-editor/_/bundle/toolbar/utils/toolbarsConfigs';
import { ToolbarName } from '@gravity-ui/markdown-editor/_/modules/toolbars/constants';
/* eslint-enable import/no-unresolved */

import { REDO_ACTION, UNDO_ACTION } from './collab-extension';

// Same unsupported actions as the shared MarkdownEditor
const removedActionNamesSet = new Set([
  ActionName.checkbox,
  ActionName.file,
  ActionName.filePopup,
  ActionName.tabs,
]);

const makeHistoryItem = (item, actionName) => ({
  ...item,
  wysiwyg: {
    ...item.wysiwyg,
    exec: (editor) => editor.actions[actionName].run(),
    isActive: () => false,
    isEnable: (editor) => editor.actions[actionName].isEnable(),
  },
});

const items = Object.fromEntries(
  Object.entries(fullPreset.items).filter(([name]) => !removedActionNamesSet.has(name)),
);

items[ActionName.undo] = makeHistoryItem(fullPreset.items[ActionName.undo], UNDO_ACTION);
items[ActionName.redo] = makeHistoryItem(fullPreset.items[ActionName.redo], REDO_ACTION);

// The cut action inserts a collapsible block, so it is labelled "Toggle" with a disclosure arrow
// instead of scissors. Inline SVG, because @gravity-ui/icons is not a direct dependency of the client.
function ToggleIcon(props) {
  return createElement(
    'svg',
    {
      width: 16,
      height: 16,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ...props,
    },
    createElement('path', { d: 'M6 3.5 10.5 8 6 12.5' }),
  );
}

items[ActionName.cut] = {
  ...fullPreset.items[ActionName.cut],
  view: { ...fullPreset.items[ActionName.cut].view, icon: { data: ToggleIcon } },
};

/*
 * Light editor chrome: no heavy toolbar. Formatting is in the floating toolbar shown on a text
 * selection, blocks are inserted with the "/" menu. The main toolbar only keeps undo and redo (the
 * Yjs actions above, so that undo stays per user), which the page styles show on touch-sized
 * screens only, where there is no keyboard shortcut.
 */
const orders = {
  ...fullPreset.orders,
  [ToolbarName.wysiwygMain]: [[ActionName.undo, ActionName.redo]],
  [ToolbarName.wysiwygHidden]: [],
  [ToolbarName.wysiwygSelection]: [
    [ActionName.bold, ActionName.italic, ActionName.mark],
    [ActionName.text, ActionName.heading2, ActionName.cut],
    [ActionName.link],
  ],
  [ToolbarName.wysiwygSlash]: [
    [
      ActionName.paragraph,
      ActionName.heading1,
      ActionName.heading2,
      ActionName.heading3,
      ActionName.cut,
      ActionName.bulletList,
      ActionName.mark,
      ActionName.horizontalRule,
    ],
  ],
};

export const toolbarsPreset = {
  items,
  orders,
};

// The "/" block menu, from the slash order above
export const commandMenuActions = getContextualToolbarsConfig(toolbarsPreset).slash;
