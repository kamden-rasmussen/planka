/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { wysiwygToolbarConfigs } from '@gravity-ui/markdown-editor';
/* eslint-disable import/no-unresolved */
import { full as fullPreset } from '@gravity-ui/markdown-editor/_/modules/toolbars/presets';
import { ActionName } from '@gravity-ui/markdown-editor/_/bundle/config/action-names';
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

const orders = Object.fromEntries(
  Object.entries(fullPreset.orders).map(([orderName, order]) => [
    orderName,
    order.map((actions) =>
      actions.filter((action) => action.id || !removedActionNamesSet.has(action)),
    ),
  ]),
);

export const toolbarsPreset = {
  items,
  orders,
};

export const commandMenuActions = wysiwygToolbarConfigs.wCommandMenuConfig.filter(
  (action) => !removedActionNamesSet.has(action.id),
);
