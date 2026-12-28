/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Only web, mail, telephone and relative links, in two layers: what the editor renders
 * (safeLinksExtension), and a guard over every link of the document (installLinkGuard) for
 * whatever is rendered in another way.
 */

import { isSafeUrl, isScriptUrl } from './safe-url';

const URL_ATTRIBUTES = ['href', 'xlink:href', 'action', 'formaction'];

// Content written by users: rendered markdown, the editor and its link popup
const CONTENT_SELECTOR = '.ProseMirror, .yfm, .g-md-link-tooltip-view';

const sanitizeElement = (element) => {
  [element, ...element.querySelectorAll('*')].forEach((child) => {
    URL_ATTRIBUTES.forEach((name) => {
      if (child.hasAttribute && child.hasAttribute(name) && !isSafeUrl(child.getAttribute(name))) {
        child.removeAttribute(name);
      }
    });
  });

  return element;
};

const isAttributes = (value) =>
  !!value && typeof value === 'object' && !Array.isArray(value) && value.nodeType === undefined;

// What a `toDOM` of ProseMirror returns (a DOM node, { dom } or an array) without unsafe links
export const sanitizeDomOutput = (output) => {
  if (Array.isArray(output)) {
    return output.map((part, index) => {
      if (index === 1 && isAttributes(part)) {
        return Object.fromEntries(
          Object.entries(part).filter(
            ([name, value]) => !URL_ATTRIBUTES.includes(name) || value === null || isSafeUrl(value),
          ),
        );
      }

      return index > 0 && typeof part === 'object' ? sanitizeDomOutput(part) : part;
    });
  }

  if (output && output.nodeType === 1) {
    return sanitizeElement(output);
  }

  if (output && output.dom && output.dom.nodeType === 1) {
    sanitizeElement(output.dom);
  }

  return output;
};

const sanitizeSpec = (spec) => ({
  ...spec,
  toDOM: (...args) => sanitizeDomOutput(spec.toDOM(...args)),
});

// The specs of the Gravity editor that render a link (or raw HTML, which may contain some)
export const safeLinksExtension = (builder) => {
  [
    ['overrideMarkSpec', 'link'],
    ['overrideNodeSpec', 'yfm_file'],
    ['overrideNodeSpec', 'html_block'],
  ].forEach(([method, name]) => {
    try {
      builder[method](name, sanitizeSpec);
    } catch {
      /* not part of this editor */
    }
  });
};

const handleLinkEvent = (event) => {
  const link = event.target && event.target.closest && event.target.closest('a, area');

  if (!link) {
    return;
  }

  const name = ['href', 'xlink:href'].find((attribute) => link.hasAttribute(attribute));

  if (!name) {
    return;
  }

  const url = link.getAttribute(name);

  // Elsewhere the app makes links of its own (downloads of blobs)
  if (isSafeUrl(url) || (!isScriptUrl(url) && !link.closest(CONTENT_SELECTOR))) {
    return;
  }

  // Also before the context menu (or a long press) could open it
  link.removeAttribute(name);

  if (event.type === 'click' || event.type === 'auxclick') {
    event.preventDefault();
  }
};

export const installLinkGuard = (target) => {
  [
    'click',
    'auxclick',
    'pointerdown',
    'mousedown',
    'touchstart',
    'contextmenu',
    'dragstart',
  ].forEach((type) => {
    target.addEventListener(type, handleLinkEvent, true);
  });
};
