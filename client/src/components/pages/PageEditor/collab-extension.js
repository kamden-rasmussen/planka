/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved
import {
  redoCommand,
  undoCommand,
  yCursorPlugin,
  ySyncPlugin,
  ySyncPluginKey,
  yUndoPlugin,
} from 'y-prosemirror';

import { createCommentPlugin } from './comment-plugin';
import { createCutStatePlugin } from './cut-state-plugin';
import { createReferencePlugin } from './reference-plugin';

/*
 * Gravity markdown editor (WYSIWYG) extension that binds the ProseMirror document to a
 * Y.XmlFragment. Gravity always installs prosemirror-history; its keymap is overridden here with
 * a higher priority, and the toolbar uses the yUndo/yRedo actions (see toolbar-preset.js), so
 * undo/redo only ever touch the current user's own changes.
 */

export const UNDO_ACTION = 'yUndo';
export const REDO_ACTION = 'yRedo';

const editableKey = new PluginKey('pageEditable');

// Pass as wysiwygConfig.extensionOptions.history: unbinds Gravity's prosemirror-history keys and
// keeps its (unused) history tiny
export const historyOptions = {
  undoKey: null,
  redoKey: null,
  config: {
    depth: 1,
  },
};

// Undo/redo keys are always handled here, even with nothing to undo, so that they never fall
// through to prosemirror-history (which would undo the shared document state)
const swallow = (command) => (state, dispatch) => {
  command(state, dispatch);
  return true;
};

// Gravity calls isEnable(state) without dispatch, and run(state, dispatch)
const createHistoryAction = (command) => () => ({
  isEnable: (state) => !!command(state),
  run: command,
});

// isEditable: () => boolean, re-read on every state update (see refreshEditable)
const createEditablePlugin = (isEditable) =>
  new Plugin({
    key: editableKey,
    props: {
      editable: () => isEditable(),
    },
  });

// y-prosemirror (1.3.x) never marks its binding destroyed, so a cursor update queued just before
// the view is destroyed (e.g. when switching tabs) is dispatched to the dead view. Marking it here
// makes that update skip the view.
const createBindingDestroyPlugin = () =>
  new Plugin({
    view: (view) => ({
      destroy: () => {
        const syncState = ySyncPluginKey.getState(view.state);

        if (syncState && syncState.binding) {
          syncState.binding.isDestroyed = true;
        }
      },
    }),
  });

export const refreshEditable = (view) => {
  view.dispatch(view.state.tr.setMeta(editableKey, true).setMeta('addToHistory', false));
};

export const createCollabExtension =
  ({ fragment, awareness, isEditable, cutState, comments, references }) =>
  (builder) => {
    const { Priority } = builder;

    if (cutState) {
      builder.addPlugin(() => createCutStatePlugin(cutState), Priority.Low);
    }

    if (comments) {
      builder.addPlugin(() => createCommentPlugin(comments), Priority.Low);
    }

    if (references) {
      builder.addPlugin(() => createReferencePlugin(references), Priority.High);
    }

    builder
      .addPlugin(() => ySyncPlugin(fragment), Priority.Highest)
      .addPlugin(() => yCursorPlugin(awareness), Priority.High)
      .addPlugin(() => yUndoPlugin(), Priority.High)
      .addPlugin(createBindingDestroyPlugin, Priority.High)
      .addPlugin(() => createEditablePlugin(isEditable), Priority.High)
      .addKeymap(
        () => ({
          'Mod-z': swallow(undoCommand),
          'Mod-y': swallow(redoCommand),
          'Mod-Shift-z': swallow(redoCommand),
        }),
        Priority.Highest,
      )
      .addAction(UNDO_ACTION, createHistoryAction(undoCommand))
      .addAction(REDO_ACTION, createHistoryAction(redoCommand));
  };
