/*
 * Pages co-editing reliability check: a writer edits offline, another one online, the offline one
 * reconnects. Both editors must merge (F4) and the page's markdown `content` must converge to the
 * merged document (F2).
 *
 * Needs a running Planka (server + client, e.g. Vite dev server proxying the API) with an admin
 * user. It creates its own users, project and page.
 *
 *   APP_URL=http://localhost:3000 ADMIN_USERNAME=demo ADMIN_PASSWORD=demo \
 *     node tests/collab/pages-collab-offline.e2e.mjs
 *
 * CHROMIUM_PATH can point to a Chromium binary when Playwright's own is not installed.
 */

/* eslint-disable no-console, no-await-in-loop, import/no-extraneous-dependencies */

import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'demo';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'demo';

const INITIAL_CONTENT = `# Collab heading

Shared para

- item one
- item two

Some ==highlighted== text

{% cut "Cut title" %}

Cut body

{% endcut %}
`;

const log = (...args) => console.log('[e2e]', ...args);
const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const api = async (method, path, token, body) => {
  const response = await fetch(`${APP_URL}/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });

  const json = await response.json().catch(() => null);

  return { status: response.status, body: json };
};

const login = async (username, password) => {
  let response = await api('POST', '/access-tokens', null, {
    emailOrUsername: username,
    password,
  });

  if (response.status === 403 && response.body.step === 'accept-terms') {
    const terms = await api('GET', '/terms');

    response = await api('POST', '/access-tokens/accept-terms', null, {
      pendingToken: response.body.pendingToken,
      signature: terms.body.item.signature,
    });
  }

  assert.equal(response.status, 200, JSON.stringify(response.body));

  return response.body.item;
};

const waitFor = async (check, message, timeout = 10000) => {
  const startedAt = Date.now();
  let lastError;

  while (Date.now() - startedAt < timeout) {
    try {
      const result = await check();

      if (result !== false) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }

    await sleep(100);
  }

  throw new Error(`Timed out: ${message}${lastError ? ` (${lastError.message})` : ''}`);
};

// Text of the editor without the remote cursor widgets (their labels are user names)
const editorText = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('[data-testid="page-editor"] .ProseMirror');
    const clone = root.cloneNode(true);
    clone.querySelectorAll('.ProseMirror-widget').forEach((element) => element.remove());
    return clone.textContent;
  });

const caretAtEndOf = async (page, text) => {
  await page
    .locator('[data-testid="page-editor"] .ProseMirror')
    .locator('p, h1, li', { hasText: text })
    .last()
    .click();
  await page.keyboard.press('End');
};

const count = (text, char) => (text.match(new RegExp(char, 'g')) || []).length;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});

const contexts = [];

// LATENCY="150-400": every frame the browsers send over a WebSocket is delayed by a random time in
// that range (in order), to simulate a real network
const [latencyMin, latencyMax] = (process.env.LATENCY || '').split('-').map(Number);
// COLLAB_EXTRA_DELAY (ms): additionally delays the collab requests (join, update, leave), to
// widen the window between the page refetch and the collab rejoin after a reconnect
const collabExtraDelay = Number(process.env.COLLAB_EXTRA_DELAY || 0);
const latencyScript =
  latencyMax > 0
    ? `(() => {
  const min = ${latencyMin};
  const max = ${latencyMax};
  const extra = ${collabExtraDelay};
  const nativeSend = WebSocket.prototype.send;
  let last = 0;
  WebSocket.prototype.send = function send(data) {
    const isCollab = typeof data === 'string' && data.includes('/collab/');
    const at = Math.max(
      last,
      Date.now() + min + Math.random() * (max - min) + (isCollab ? extra : 0),
    );
    last = at;
    setTimeout(() => {
      try { nativeSend.call(this, data); } catch (e) { /* closed */ }
    }, Math.max(0, at - Date.now()));
  };
  // Incoming frames are delayed too (in order)
  const desc = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');
  let lastIn = 0;
  Object.defineProperty(WebSocket.prototype, 'onmessage', {
    configurable: true,
    get() { return desc.get.call(this); },
    set(handler) {
      desc.set.call(this, handler && ((event) => {
        const at = Math.max(lastIn, Date.now() + min + Math.random() * (max - min));
        lastIn = at;
        setTimeout(() => handler.call(this, event), Math.max(0, at - Date.now()));
      }));
    },
  });
})();`
    : null;

let admin;
let projectId;
const userIds = [];

try {
  admin = await login(ADMIN_USERNAME, ADMIN_PASSWORD);
  const suffix = Date.now().toString(36);

  const users = {};
  // eslint-disable-next-line no-restricted-syntax
  for (const name of ['alice', 'bob']) {
    const username = `${name}${suffix}`;
    const response = await api('POST', '/users', admin, {
      username,
      email: `${username}@test.test`,
      password: 'collab-pass-123',
      name: name[0].toUpperCase() + name.slice(1),
      role: 'boardUser',
    });

    assert.equal(response.status, 200, JSON.stringify(response.body));

    userIds.push(response.body.item.id);

    users[name] = {
      id: response.body.item.id,
      token: await login(username, 'collab-pass-123'),
    };
  }

  const projectResponse = await api('POST', '/projects', admin, {
    type: 'private',
    name: `Offline ${suffix}`,
  });
  assert.equal(projectResponse.status, 200, JSON.stringify(projectResponse.body));
  projectId = projectResponse.body.item.id;

  const pageResponse = await api('POST', `/projects/${projectResponse.body.item.id}/pages`, admin, {
    position: 65536,
    name: 'Offline page',
    content: INITIAL_CONTENT,
  });
  assert.equal(pageResponse.status, 200, JSON.stringify(pageResponse.body));
  const pageId = pageResponse.body.item.id;

  // eslint-disable-next-line no-restricted-syntax
  for (const name of ['alice', 'bob']) {
    const response = await api('POST', `/pages/${pageId}/permissions`, admin, {
      userId: users[name].id,
      canRead: true,
      canWrite: true,
      canDelete: false,
      isAdmin: false,
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
  }

  const open = async (name) => {
    const context = await browser.newContext();
    contexts.push(context);

    if (latencyScript) {
      await context.addInitScript(latencyScript);
    }

    // Remember the sockets: going offline must also drop them, like a real network loss does (the
    // browser keeps already open WebSockets alive for a while)
    await context.addInitScript(`(() => {
  const Native = WebSocket;
  window.openSockets = [];
  window.WebSocket = class extends Native {
    constructor(...args) {
      super(...args);
      window.openSockets.push(this);
    }
  };
})();`);

    const { host } = new URL(APP_URL);
    await context.addCookies(
      [
        ['accessToken', users[name].token],
        ['accessTokenVersion', '1'],
      ].map(([cookieName, value]) => ({
        name: cookieName,
        value,
        domain: host.split(':')[0],
        path: '/',
      })),
    );

    const page = await context.newPage();
    page.on('pageerror', (error) => console.log(`[${name} pageerror]`, error.message));

    await page.goto(`${APP_URL}/pages/${pageId}`);
    await page
      .locator('[data-testid="page-editor"] .ProseMirror')
      .waitFor({ state: 'visible', timeout: 60000 });

    return { context, page };
  };

  const getContent = async () => (await api('GET', `/pages/${pageId}`, admin)).body.item.content;

  const alice = await open('alice');
  await waitFor(async () => (await editorText(alice.page)).includes('Cut body'), 'alice init');
  const bob = await open('bob');
  await waitFor(async () => (await editorText(bob.page)).includes('Cut body'), 'bob synced');

  const rounds = Number(process.env.ROUNDS || 3);

  for (let round = 1; round <= rounds; round += 1) {
    const bobText = ` offline-bob-${round}`;
    const aliceText = ` online-alice-${round}`;

    await bob.context.setOffline(true);
    await bob.page.evaluate(() => {
      window.openSockets.forEach((socket) => {
        if (socket.url.includes('/socket.io') || socket.url.includes('/engine.io')) socket.close();
      });
    });
    await sleep(500);
    await caretAtEndOf(bob.page, 'item one');
    await bob.page.keyboard.type(bobText);
    await caretAtEndOf(alice.page, 'Cut body');
    await alice.page.keyboard.type(aliceText);

    // Long enough for bob's markdown snapshot to be attempted while offline
    await sleep(round % 2 ? 4500 : 1500);
    await bob.context.setOffline(false);
    const reconnectedAt = Date.now();

    await waitFor(
      async () => {
        const [a, b] = await Promise.all([editorText(alice.page), editorText(bob.page)]);
        return a === b && a.includes(bobText) && a.includes(aliceText);
      },
      `round ${round}: offline edits merge after reconnect`,
      20000,
    );
    log(`round ${round}: merged ${Date.now() - reconnectedAt}ms after reconnect`);

    await waitFor(
      async () => {
        const content = await getContent();
        return content.includes(bobText) && content.includes(aliceText);
      },
      `round ${round}: content follows the merged document`,
      12000,
    );
    log(`round ${round}: content converged ${Date.now() - reconnectedAt}ms after reconnect`);
  }

  log('ALL PASSED');
} catch (error) {
  console.error('[e2e] FAILED', error);
  process.exitCode = 1;
} finally {
  // Remove what this run created
  if (admin) {
    if (projectId) {
      await api('DELETE', `/projects/${projectId}`, admin).catch(() => {});
    }

    await Promise.all(userIds.map((id) => api('DELETE', `/users/${id}`, admin).catch(() => {})));
  }

  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
