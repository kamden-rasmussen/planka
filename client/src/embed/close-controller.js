/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/*
 * The "close" message of the app: save everything, leave, answer `closed`. When it cannot be saved
 * in time the page stays joined and usable; `force` leaves at once.
 */

export const CLOSE_TIMEOUT = 6000;

const withTimeout = (promise, timeout) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeout);

    Promise.resolve(promise)
      .then(resolve, () => resolve(false))
      .finally(() => clearTimeout(timer));
  });

// save(deadline) -> Promise<boolean>, leave() -> Promise, onStateChange('open'|'closing'|'closed')
export const createCloseController = ({
  save,
  leave,
  post,
  blur = () => {},
  onStateChange = () => {},
  timeout = CLOSE_TIMEOUT,
}) => {
  let attempt = 0;
  let isClosing = false;
  let closedMessage = null;

  const finish = (saved) => {
    closedMessage = { type: 'closed', saved };
    onStateChange('closed');
    post(closedMessage);
  };

  const close = async () => {
    if (closedMessage) {
      post(closedMessage);
      return;
    }

    if (isClosing) {
      return;
    }

    isClosing = true;
    attempt += 1;
    const current = attempt;

    onStateChange('closing');
    blur();

    const isSaved = await withTimeout(save(Date.now() + timeout), timeout);

    if (current !== attempt) {
      return; // forced meanwhile
    }

    if (!isSaved) {
      isClosing = false;
      onStateChange('open');
      post({ type: 'closed', saved: false });
      return;
    }

    await withTimeout(leave(), timeout);

    if (current === attempt) {
      finish(true);
    }
  };

  const forceClose = () => {
    if (closedMessage) {
      post(closedMessage);
      return;
    }

    attempt += 1;
    Promise.resolve(leave()).catch(() => {});
    finish(false);
  };

  return {
    receive(message) {
      if (message.type !== 'close') {
        return Promise.resolve();
      }

      if (message.force) {
        forceClose();
        return Promise.resolve();
      }

      return close();
    },
  };
};
