/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved

import { isArrowTap } from '../../../embed/layout';

/*
 * Shared open state of YFM cut blocks inside the editor (the page's `openCuts`, followed live by
 * everyone reading the page, e.g. the mobile presenter view). Open state is a class toggled by
 * Gravity's cut title node view, never part of the shared document. Cuts are identified by the
 * path of their titles, "Parent/Child", with "#n" for the n-th repeat of a title among siblings:
 * the same keys as the mobile app, so both follow one state.
 * The state is applied to each cut element ProseMirror creates (remote edits re-render cuts) and
 * whenever it changes; toggling a cut, or renaming an open one, shares the new state.
 */

export const EDITOR_CUT_SELECTOR = '.yfm-cut';
const OPEN_CLASS = 'yfm-cut-open';
const TITLE_SELECTOR = '.yfm-cut-title';
const TITLE_INNER_SELECTOR = '.g-md-yfm-cut-title-inner';

const key = new PluginKey('pageCutState');

export const getEditorCutElements = (root) =>
  root ? Array.from(root.querySelectorAll(EDITOR_CUT_SELECTOR)) : [];

// Map of cut element => key, in document order (parents come before their children)
export const getEditorCutKeys = (root) => {
  const keys = new Map();
  const counts = new Map();

  getEditorCutElements(root).forEach((element) => {
    const parent = element.parentElement && element.parentElement.closest(EDITOR_CUT_SELECTOR);
    const parentKey = (parent && keys.get(parent)) || '';
    const title = element.querySelector(TITLE_SELECTOR);
    const name = title ? title.textContent.trim() : '';

    const countKey = `${parentKey}\n${name}`;
    const occurrence = counts.get(countKey) || 0;
    counts.set(countKey, occurrence + 1);

    keys.set(
      element,
      `${parentKey ? `${parentKey}/` : ''}${name}${occurrence ? `#${occurrence}` : ''}`,
    );
  });

  return keys;
};

export const collectEditorOpenCuts = (root) =>
  Array.from(getEditorCutKeys(root))
    .filter(([element]) => element.classList.contains(OPEN_CLASS))
    .map(([, cutKey]) => cutKey);

export const applyEditorOpenCuts = (root, openCuts) => {
  const openSet = new Set(openCuts);

  getEditorCutKeys(root).forEach((cutKey, element) => {
    element.classList.toggle(OPEN_CLASS, openSet.has(cutKey));
  });
};

export const setAllEditorCutsOpen = (root, isOpen) => {
  getEditorCutElements(root).forEach((element) => {
    element.classList.toggle(OPEN_CLASS, isOpen);
  });

  return collectEditorOpenCuts(root);
};

export const isSameCuts = (a, b) => {
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((cutKey) => set.has(cutKey));
};

// Touch screens: a tap on the arrow of a section opens or closes it without focusing the editor
// (which would bring up the keyboard). Returns the cleanup.
const bindArrowTaps = (dom, onToggle) => {
  let start = null;

  const getTitle = (event) => {
    const title = event.target.closest && event.target.closest(TITLE_SELECTOR);
    return title && !event.target.closest(TITLE_INNER_SELECTOR) ? title : null;
  };

  const getPoint = ({ clientX, clientY }) => ({ x: clientX, y: clientY });

  const handleTouchStart = (event) => {
    start = event.touches.length === 1 && getTitle(event) ? getPoint(event.touches[0]) : null;
  };

  const handleTouchEnd = (event) => {
    const title = getTitle(event);
    const point = start;
    start = null;

    if (
      !title ||
      !point ||
      !isArrowTap(point, getPoint(event.changedTouches[0]), title.getBoundingClientRect())
    ) {
      return;
    }

    // No emulated mouse events and click: they would focus the editor
    event.preventDefault();
    title.parentElement.classList.toggle(OPEN_CLASS);
    onToggle();
  };

  // A pointer (trackpad) on the arrow: the click still toggles, the focus does not move
  const handleMouseDown = (event) => {
    const title = getTitle(event);
    const point = getPoint(event);

    if (title && isArrowTap(point, point, title.getBoundingClientRect())) {
      event.preventDefault();
    }
  };

  dom.addEventListener('touchstart', handleTouchStart, { passive: true });
  dom.addEventListener('touchend', handleTouchEnd);
  dom.addEventListener('mousedown', handleMouseDown, true);

  return () => {
    dom.removeEventListener('touchstart', handleTouchStart);
    dom.removeEventListener('touchend', handleTouchEnd);
    dom.removeEventListener('mousedown', handleMouseDown, true);
  };
};

// getOpenCuts: () => string[] | undefined (undefined while not known yet),
// onOpenCutsChange: (openCuts) => void, onCutsChange: (total) => void,
// isArrowTapHandled: toggle by tapping the arrow without focusing the editor
export const createCutStatePlugin = ({
  getOpenCuts,
  onOpenCutsChange,
  onCutsChange,
  isArrowTapHandled,
}) =>
  new Plugin({
    key,
    view: (view) => {
      const seen = new WeakSet();
      let total = -1;

      const sync = (_, prevState) => {
        const openCuts = getOpenCuts();
        const keys = getEditorCutKeys(view.dom);
        const openSet = new Set(openCuts || []);

        keys.forEach((cutKey, element) => {
          if (seen.has(element)) {
            return;
          }

          seen.add(element);

          if (openCuts) {
            element.classList.toggle(OPEN_CLASS, openSet.has(cutKey));
          }
        });

        // A changed title changes the key of an open cut (or a new cut opens): share what is shown
        if (openCuts && prevState && view.state.doc !== prevState.doc) {
          const shown = collectEditorOpenCuts(view.dom);

          if (!isSameCuts(shown, openCuts)) {
            onOpenCutsChange(shown);
          }
        }

        if (keys.size !== total) {
          total = keys.size;
          onCutsChange(total);
        }
      };

      // The node view toggles the class on its own (target phase); this runs after it
      const handleClick = (event) => {
        const title = event.target.closest && event.target.closest(TITLE_SELECTOR);

        if (!title || event.target.closest(TITLE_INNER_SELECTOR)) {
          return;
        }

        onOpenCutsChange(collectEditorOpenCuts(view.dom));
      };

      view.dom.addEventListener('click', handleClick);
      const unbindArrowTaps =
        isArrowTapHandled &&
        bindArrowTaps(view.dom, () => onOpenCutsChange(collectEditorOpenCuts(view.dom)));
      sync();

      return {
        update: sync,
        destroy: () => {
          view.dom.removeEventListener('click', handleClick);

          if (unbindArrowTaps) {
            unbindArrowTaps();
          }
        },
      };
    },
  });
