/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved

import { isTap } from '../../../embed/layout';

/*
 * References to cards and boards are ordinary markdown links to their path, so they live in the
 * page markdown like any link. Clicking one opens it in the app, also while editing.
 */

const referenceKey = new PluginKey('pageReferences');

export const isReferencePath = (path, basePath = '') =>
  !!path &&
  path.startsWith(`${basePath}/`) &&
  /^\/(cards|boards)\/\d+$/.test(path.slice(basePath.length));

// Replaces the selection by a link to `path` labelled `name`, followed by a plain space
export const insertReference = (view, { name, path }) => {
  const { schema, selection, tr } = view.state;
  const link = schema.marks.link.create({ href: path });

  tr.replaceWith(selection.from, selection.to, [schema.text(name, [link]), schema.text(' ')]);
  view.dispatch(tr.scrollIntoView());
  view.focus();
};

// onOpen(path, isNewTab). isTapHandled (touch screens): a tap opens the reference without focusing
// the editor, which would bring up the keyboard
export const createReferencePlugin = ({ basePath, onOpen, isTapHandled }) => {
  let start = null;

  const getPath = (event) => {
    const element = event.target.closest && event.target.closest('a[href]');
    const path = element && element.getAttribute('href');

    return isReferencePath(path, basePath) ? path : null;
  };

  const getPoint = ({ clientX, clientY }) => ({ x: clientX, y: clientY });

  return new Plugin({
    key: referenceKey,
    props: {
      handleDOMEvents: {
        touchstart: (view, event) => {
          start = isTapHandled && getPath(event) ? getPoint(event.touches[0]) : null;
          return false;
        },
        touchend: (view, event) => {
          const path = start && getPath(event);
          const point = start;
          start = null;

          if (!path || !isTap(point, getPoint(event.changedTouches[0]))) {
            return false;
          }

          event.preventDefault(); // no click follows
          onOpen(path, false);

          return true;
        },
        click: (view, event) => {
          const path = getPath(event);

          if (!path) {
            return false;
          }

          event.preventDefault();
          onOpen(path, event.metaKey || event.ctrlKey);

          return true;
        },
      },
    },
  });
};
