/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * Messages between the embedded page and the app. Page to app:
 * `window.ReactNativeWebView.postMessage(json)` (nothing in a browser). App to page:
 * `window.plankaEmbed.receive(message)`; messages that arrive before the page listens are queued.
 */

export const PROTOCOL = 1;

const parseMessage = (message) => {
  let value = message;

  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }

  return value && typeof value.type === 'string' ? value : null;
};

export const createBridge = (target) => {
  let listener = null;
  const queue = [];

  return {
    isInApp: () => !!target.ReactNativeWebView,
    post(message) {
      if (target.ReactNativeWebView) {
        target.ReactNativeWebView.postMessage(JSON.stringify(message));
      }
    },
    receive(message) {
      const parsed = parseMessage(message);

      if (!parsed) {
        return;
      }

      if (listener) {
        listener(parsed);
      } else {
        queue.push(parsed);
      }
    },
    listen(nextListener) {
      listener = nextListener;
      queue.splice(0).forEach((message) => nextListener(message));

      return () => {
        if (listener === nextListener) {
          listener = null;
        }
      };
    },
  };
};
