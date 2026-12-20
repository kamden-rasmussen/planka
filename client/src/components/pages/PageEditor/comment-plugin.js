/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

import { Plugin, PluginKey } from '@gravity-ui/markdown-editor/pm/state'; // eslint-disable-line import/no-unresolved
import { Decoration, DecorationSet } from '@gravity-ui/markdown-editor/pm/view'; // eslint-disable-line import/no-unresolved
import * as Y from 'yjs';
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from 'y-prosemirror';

import { isOpenThread, isSuggestion } from '../../../utils/page-comments';

/*
 * Comments and suggested changes anchored to ranges of the page text. An anchor is a pair of Yjs
 * relative positions, so it follows the text through everybody's edits (and survives reloads).
 * Open threads are highlighted in the editor; clicking a highlight activates its comment.
 */

const commentKey = new PluginKey('pageComments');

export const COMMENT_ATTRIBUTE = 'data-comment-id';

const getBinding = (state) => {
  const syncState = ySyncPluginKey.getState(state);

  return syncState && syncState.binding && syncState.binding.type ? syncState.binding : null;
};

const toRelative = (binding, pos) =>
  Y.relativePositionToJSON(absolutePositionToRelativePosition(pos, binding.type, binding.mapping));

const toAbsolute = (binding, relativePosition) =>
  relativePositionToAbsolutePosition(
    binding.doc,
    binding.type,
    Y.createRelativePositionFromJSON(relativePosition),
    binding.mapping,
  );

// { from, to } of the stored anchor in the document of the state, or null when its text is gone
const resolveAnchorInState = (state, anchor) => {
  const binding = getBinding(state);

  if (!binding || !anchor || !anchor.from || !anchor.to) {
    return null;
  }

  try {
    const from = toAbsolute(binding, anchor.from);
    const to = toAbsolute(binding, anchor.to);

    if (from === null || to === null || from >= to || to > state.doc.content.size) {
      return null;
    }

    return { from, to };
  } catch {
    return null;
  }
};

export const resolveAnchor = (view, anchor) => resolveAnchorInState(view.state, anchor);

const textOf = (view, from, to) => view.state.doc.textBetween(from, to, ' ');

// The anchor and the quoted text of the current (non-empty) selection, or null
export const getSelectionAnchor = (view) => {
  const binding = getBinding(view.state);
  const { from, to, empty } = view.state.selection;

  if (!binding || empty) {
    return null;
  }

  const quotedText = textOf(view, from, to);

  if (!quotedText.trim()) {
    return null;
  }

  return {
    quotedText,
    anchor: {
      from: toRelative(binding, from),
      to: toRelative(binding, to),
    },
  };
};

// Replaces the quoted text of a suggestion by its suggested text. Resolves to 'ok', 'missing'
// (the text is gone) or 'changed' (the text is not the one the suggestion was made on).
export const applySuggestion = (view, comment) => {
  const range = resolveAnchor(view, comment.anchor);

  if (!range) {
    return 'missing';
  }

  if (textOf(view, range.from, range.to) !== comment.quotedText) {
    return 'changed';
  }

  const { tr } = view.state;

  if (comment.suggestedText) {
    tr.insertText(comment.suggestedText, range.from, range.to);
  } else {
    tr.delete(range.from, range.to);
  }

  view.dispatch(tr);

  return 'ok';
};

export const scrollToComment = (view, comment) => {
  const range = resolveAnchor(view, comment.anchor);

  if (!range) {
    return false;
  }

  const { node } = view.domAtPos(range.from);
  const element = node.nodeType === 1 ? node : node.parentElement;

  if (element) {
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  return true;
};

// Redraws the highlights (after the comments or the active comment changed)
export const refreshComments = (view) => {
  view.dispatch(view.state.tr.setMeta(commentKey, true).setMeta('addToHistory', false));
};

// getComments() -> the top-level comments, getActiveId() -> the active comment id,
// onCommentClick(id), onSelectionChange({ from, to, rect } | null)
export const createCommentPlugin = ({
  getComments,
  getActiveId,
  onCommentClick,
  onSelectionChange,
}) =>
  new Plugin({
    key: commentKey,
    props: {
      decorations: (state) => {
        if (!getBinding(state)) {
          return null;
        }

        const activeId = getActiveId();

        const decorations = getComments()
          .filter((comment) => !comment.parentId && isOpenThread(comment))
          .map((comment) => {
            const range = resolveAnchorInState(state, comment.anchor);

            return (
              range &&
              Decoration.inline(range.from, range.to, {
                class: [
                  'pg-comment',
                  isSuggestion(comment) && 'pg-comment-suggestion',
                  comment.id === activeId && 'pg-comment-active',
                ]
                  .filter(Boolean)
                  .join(' '),
                [COMMENT_ATTRIBUTE]: comment.id,
              })
            );
          })
          .filter(Boolean);

        return DecorationSet.create(state.doc, decorations);
      },
      handleClick: (view, pos, event) => {
        const element = event.target.closest && event.target.closest(`[${COMMENT_ATTRIBUTE}]`);

        if (element) {
          onCommentClick(element.getAttribute(COMMENT_ATTRIBUTE));
        }

        return false;
      },
    },
    view: (editorView) => {
      const report = () => {
        const { from, to, empty } = editorView.state.selection;

        if (empty) {
          onSelectionChange(null);
          return;
        }

        const start = editorView.coordsAtPos(from);
        const end = editorView.coordsAtPos(to);

        onSelectionChange({
          from,
          to,
          rect: {
            top: Math.min(start.top, end.top),
            bottom: Math.max(start.bottom, end.bottom),
            left: Math.min(start.left, end.left),
            right: Math.max(start.right, end.right),
          },
        });
      };

      window.addEventListener('scroll', report, true);

      return {
        update: (view, prevState) => {
          if (!view.state.selection.eq(prevState.selection)) {
            report();
          }
        },
        destroy: () => {
          window.removeEventListener('scroll', report, true);
        },
      };
    },
  });
