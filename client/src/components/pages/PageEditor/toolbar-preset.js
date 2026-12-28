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
import { ToolbarDataType } from '@gravity-ui/markdown-editor/_/bundle/toolbar/types';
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

function CardIcon(props) {
  return createElement(
    'svg',
    { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', ...props },
    createElement('path', { d: 'M2.5 3.5h11v9h-11zM5 6.5h6M5 9.5h3' }),
  );
}

function BoardIcon(props) {
  return createElement(
    'svg',
    { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', ...props },
    createElement('path', { d: 'M2.5 2.5h11v11h-11zM6 2.5v11M10 2.5v11' }),
  );
}

const CARD_REFERENCE = 'card';
const BOARD_REFERENCE = 'board';

// The id and title are what typing "/card" or "/board" matches
const makeReferenceItem = (type, title, icon, onReference) => ({
  view: {
    type: ToolbarDataType.SingleButton,
    title,
    icon: { data: icon },
  },
  wysiwyg: {
    exec: () => onReference(type),
    isActive: () => false,
    isEnable: () => true,
  },
});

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
    [CARD_REFERENCE, BOARD_REFERENCE],
  ],
};

// The formatting actions of the embedded page's toolbar (`editor` is the WYSIWYG editor)
const TOOLBAR_ACTIONS = [
  'undo',
  'redo',
  'bold',
  'italic',
  'bulletList',
  'orderedList',
  'sinkListItem',
  'liftListItem',
];

const HEADINGS = ['heading1', 'heading2', 'heading3'];

const getItem = (name) => items[ActionName[name]].wysiwyg;

// { [name]: { isActive, isEnabled } }, plus `heading`
export const getToolbarState = (editor) => ({
  ...Object.fromEntries(
    TOOLBAR_ACTIONS.map((name) => [
      name,
      {
        isActive: !!getItem(name).isActive(editor),
        isEnabled: !!getItem(name).isEnable(editor),
      },
    ]),
  ),
  heading: {
    isActive: HEADINGS.some((name) => getItem(name).isActive(editor)),
    isEnabled: true,
  },
});

// `heading` cycles: text, the three heading levels, text
export const runToolbarAction = (editor, name) => {
  if (name === 'heading') {
    const level = HEADINGS.findIndex((heading) => getItem(heading).isActive(editor));
    getItem(HEADINGS[level + 1] || 'paragraph').exec(editor);
    return;
  }

  // Pressing the button of the current list again takes the line out of it
  if ((name === 'bulletList' || name === 'orderedList') && getItem(name).isActive(editor)) {
    getItem('liftListItem').exec(editor);
    return;
  }

  getItem(name).exec(editor);
};

// onReference(type: 'card' | 'board'), titles: { card, board }, isBare: no selection toolbar
export const createToolbars = ({ onReference, titles, isBare }) => {
  const toolbarsPreset = {
    items: {
      ...items,
      [CARD_REFERENCE]: makeReferenceItem(CARD_REFERENCE, titles.card, CardIcon, onReference),
      [BOARD_REFERENCE]: makeReferenceItem(BOARD_REFERENCE, titles.board, BoardIcon, onReference),
    },
    orders: isBare ? { ...orders, [ToolbarName.wysiwygSelection]: [] } : orders,
  };

  return {
    toolbarsPreset,
    // The "/" block menu, from the slash order above
    commandMenuActions: getContextualToolbarsConfig(toolbarsPreset).slash,
  };
};
