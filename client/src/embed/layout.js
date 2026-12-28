/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Geometry of the embedded page: the visible viewport (above the keyboard), the caret and the
// arrows of the collapsible sections

const COMPACT_HEIGHT = 300;
const CARET_MARGIN = 24;
const ARROW_WIDTH = 40;
const TAP_SLOP = 10;

export const getViewportBox = ({ visualViewport, innerHeight }) =>
  visualViewport
    ? {
        top: Math.max(0, Math.round(visualViewport.offsetTop)),
        height: Math.round(visualViewport.height),
      }
    : { top: 0, height: innerHeight };

// Little room left (a phone in landscape with the keyboard up): hide what is not needed to type
export const isCompactHeight = (height) => height < COMPACT_HEIGHT;

// How far to scroll the container (positive: down) to bring the caret into view
export const getCaretScrollDelta = (caret, container, margin = CARET_MARGIN) => {
  const height = container.bottom - container.top;
  const space = Math.min(margin, Math.max(0, (height - (caret.bottom - caret.top)) / 2));

  if (caret.bottom > container.bottom - space) {
    return Math.ceil(caret.bottom - (container.bottom - space));
  }

  if (caret.top < container.top + space) {
    return Math.floor(caret.top - (container.top + space));
  }

  return 0;
};

// A tap, not a scroll: the finger did not move
export const isTap = (start, end) =>
  Math.abs(end.x - start.x) <= TAP_SLOP && Math.abs(end.y - start.y) <= TAP_SLOP;

// A tap on the arrow at the start of a section title
export const isArrowTap = (start, end, titleRect) =>
  isTap(start, end) && end.x >= titleRect.left - TAP_SLOP && end.x <= titleRect.left + ARROW_WIDTH;
