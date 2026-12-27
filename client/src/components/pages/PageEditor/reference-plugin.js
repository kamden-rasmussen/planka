/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved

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

// onOpen(path, isNewTab)
export const createReferencePlugin = ({ basePath, onOpen }) =>
  new Plugin({
    key: referenceKey,
    props: {
      handleDOMEvents: {
        click: (view, event) => {
          const element = event.target.closest && event.target.closest('a[href]');
          const path = element && element.getAttribute('href');

          if (!isReferencePath(path, basePath)) {
            return false;
          }

          event.preventDefault();
          onOpen(path, event.metaKey || event.ctrlKey);

          return true;
        },
      },
    },
  });
