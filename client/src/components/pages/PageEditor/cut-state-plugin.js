/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved

/*
 * Remembered open state of YFM cut blocks inside the editor. Open state is local UI (a class
 * toggled by Gravity's cut title node view), never part of the shared document. Cuts are
 * identified by their index in document order, the same scheme as utils/page-cut-state.
 * The stored state is applied once to each cut element ProseMirror creates, so remote edits that
 * re-render a cut keep its remembered state, and saved again whenever the user toggles a cut.
 */

export const EDITOR_CUT_SELECTOR = '.yfm-cut';
const OPEN_CLASS = 'yfm-cut-open';
const TITLE_SELECTOR = '.yfm-cut-title';
const TITLE_INNER_SELECTOR = '.g-md-yfm-cut-title-inner';

const key = new PluginKey('pageCutState');

export const getEditorCutElements = (root) =>
  root ? Array.from(root.querySelectorAll(EDITOR_CUT_SELECTOR)) : [];

export const collectEditorCutState = (root) =>
  getEditorCutElements(root).reduce(
    (result, element, index) => ({
      ...result,
      [index]: element.classList.contains(OPEN_CLASS),
    }),
    {},
  );

export const setAllEditorCutsOpen = (root, isOpen) => {
  getEditorCutElements(root).forEach((element) => {
    element.classList.toggle(OPEN_CLASS, isOpen);
  });

  return collectEditorCutState(root);
};

// readState: () => { [index]: boolean }, writeState: (state) => void,
// onCutsChange: (total) => void
export const createCutStatePlugin = ({ readState, writeState, onCutsChange }) =>
  new Plugin({
    key,
    view: (view) => {
      const seen = new WeakSet();
      let total = -1;

      const sync = () => {
        const state = readState();
        const elements = getEditorCutElements(view.dom);

        elements.forEach((element, index) => {
          if (seen.has(element)) {
            return;
          }

          seen.add(element);

          if (state[index] !== undefined) {
            element.classList.toggle(OPEN_CLASS, !!state[index]);
          }
        });

        if (elements.length !== total) {
          total = elements.length;
          onCutsChange(total);
        }
      };

      // The node view toggles the class on its own (target phase); this runs after it
      const handleClick = (event) => {
        const title = event.target.closest && event.target.closest(TITLE_SELECTOR);

        if (!title || event.target.closest(TITLE_INNER_SELECTOR)) {
          return;
        }

        writeState(collectEditorCutState(view.dom));
      };

      view.dom.addEventListener('click', handleClick);
      sync();

      return {
        update: sync,
        destroy: () => {
          view.dom.removeEventListener('click', handleClick);
        },
      };
    },
  });
