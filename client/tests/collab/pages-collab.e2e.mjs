/*
 * Pages co-editing end-to-end check (Playwright, several browser contexts).
 *
 * Needs a running Planka (server + client, e.g. Vite dev server proxying the API) with an admin
 * user. It creates its own users, project and page.
 *
 *   APP_URL=http://localhost:3000 ADMIN_USERNAME=demo ADMIN_PASSWORD=demo \
 *     node tests/collab/pages-collab.e2e.mjs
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
  let response = await api('POST', '/access-tokens', null, { emailOrUsername: username, password });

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

try {
  const admin = await login(ADMIN_USERNAME, ADMIN_PASSWORD);
  const suffix = Date.now().toString(36);

  const users = {};
  // eslint-disable-next-line no-restricted-syntax
  for (const name of ['alice', 'bob', 'victor']) {
    const username = `${name}${suffix}`;
    const response = await api('POST', '/users', admin, {
      username,
      email: `${username}@test.test`,
      password: 'collab-pass-123',
      name: name[0].toUpperCase() + name.slice(1),
      role: 'boardUser',
    });

    assert.equal(response.status, 200, JSON.stringify(response.body));

    users[name] = {
      id: response.body.item.id,
      token: await login(username, 'collab-pass-123'),
    };
  }

  const projectResponse = await api('POST', '/projects', admin, {
    type: 'private',
    name: `Collab ${suffix}`,
  });
  assert.equal(projectResponse.status, 200, JSON.stringify(projectResponse.body));
  const projectId = projectResponse.body.item.id;

  const pageResponse = await api('POST', `/projects/${projectId}/pages`, admin, {
    position: 65536,
    name: 'Collab page',
    content: INITIAL_CONTENT,
  });
  assert.equal(pageResponse.status, 200, JSON.stringify(pageResponse.body));
  const pageId = pageResponse.body.item.id;

  const grant = async (name, canWrite) => {
    const response = await api('POST', `/pages/${pageId}/permissions`, admin, {
      userId: users[name].id,
      canRead: true,
      canWrite,
      canDelete: false,
      isAdmin: false,
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
  };

  await grant('alice', true);
  await grant('bob', true);
  await grant('victor', false);

  const open = async (name) => {
    const context = await browser.newContext();
    contexts.push(context);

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

  const alice = await open('alice');
  await waitFor(async () => (await editorText(alice.page)).includes('Cut body'), 'alice init');

  const bob = await open('bob');
  const victor = await open('victor');

  await waitFor(async () => (await editorText(bob.page)).includes('Cut body'), 'bob synced');
  await waitFor(async () => (await editorText(victor.page)).includes('Cut body'), 'victor synced');

  // Structure survived the markdown -> document build
  assert.equal(await bob.page.locator('.ProseMirror .yfm-cut').count(), 1);
  assert.equal(await bob.page.locator('.ProseMirror mark').count(), 1);
  assert.equal(await bob.page.locator('.ProseMirror h1').count(), 1);
  assert.equal(await bob.page.locator('.ProseMirror li').count(), 2);
  log('initial document built and synced');

  // 1. Two editors typing in the same paragraph at the same time converge
  await caretAtEndOf(alice.page, 'Shared para');
  await caretAtEndOf(bob.page, 'Shared para');

  await Promise.all([
    alice.page.keyboard.type(' AAAAAAAA', { delay: 40 }),
    bob.page.keyboard.type(' BBBBBBBB', { delay: 40 }),
  ]);

  const converged = await waitFor(async () => {
    const [a, b, v] = await Promise.all([
      editorText(alice.page),
      editorText(bob.page),
      editorText(victor.page),
    ]);

    return a === b && b === v && count(a, 'A') >= 8 && count(a, 'B') >= 8 ? a : false;
  }, 'concurrent typing converges');
  assert.equal(count(converged, 'A'), 8);
  assert.equal(count(converged, 'B'), 8);
  log('concurrent typing converged');

  // Presence and live cursors
  await waitFor(
    async () => (await alice.page.locator('[data-testid="page-presence"] span').count()) === 3,
    'alice sees 3 users',
  );
  await waitFor(
    async () => (await alice.page.locator('.ProseMirror-yjs-cursor').count()) >= 1,
    'alice sees a remote cursor',
  );
  log('presence and cursors shown');

  // 2. Per-user undo: bob undoes his typing, alice's stays
  await bob.page.keyboard.press('ControlOrMeta+z');
  await waitFor(async () => {
    const text = await editorText(alice.page);
    return count(text, 'B') === 0 && count(text, 'A') === 8;
  }, "bob's undo only removes bob's text");
  log('undo is per user');

  // 3. The viewer sees edits live but cannot type
  assert.equal(
    await victor.page
      .locator('[data-testid="page-editor"] .ProseMirror')
      .getAttribute('contenteditable'),
    'false',
  );
  const victorBefore = await editorText(victor.page);
  await victor.page.locator('.ProseMirror p', { hasText: 'Shared para' }).click();
  await victor.page.keyboard.type('VICTOR');
  await sleep(500);
  assert.equal(await editorText(victor.page), victorBefore);
  assert.equal(await victor.page.locator('.g-md-toolbar').count(), 0, 'no toolbar for viewers');

  await caretAtEndOf(alice.page, 'item two');
  await alice.page.keyboard.type(' live for victor');
  await waitFor(
    async () => (await editorText(victor.page)).includes('live for victor'),
    'victor sees the edit live',
  );
  log('viewer is read-only and live');

  // 4. Offline edits merge on reconnect
  await bob.context.setOffline(true);
  await sleep(1500);
  await caretAtEndOf(bob.page, 'item one');
  await bob.page.keyboard.type(' offline bob');
  await caretAtEndOf(alice.page, 'Cut body');
  await alice.page.keyboard.type(' online alice');
  await sleep(1500);
  assert.ok(
    !(await editorText(alice.page)).includes('offline bob'),
    "bob's offline edit must not reach alice while offline",
  );
  await bob.context.setOffline(false);

  const merged = await waitFor(
    async () => {
      const [a, b] = await Promise.all([editorText(alice.page), editorText(bob.page)]);
      return a === b && a.includes('offline bob') && a.includes('online alice') ? a : false;
    },
    'offline edits merge after reconnect',
    30000,
  );
  assert.ok(merged);
  log('offline edits merged after reconnect');

  // 5. Expand all / Collapse all and the remembered cut state
  await alice.page.getByRole('button', { name: 'Collapse all' }).click();
  assert.equal(await alice.page.locator('.ProseMirror .yfm-cut.yfm-cut-open').count(), 0);
  await alice.page.getByRole('button', { name: 'Expand all' }).click();
  assert.equal(await alice.page.locator('.ProseMirror .yfm-cut.yfm-cut-open').count(), 1);
  // Open state is local: bob's cut is unaffected by alice's toggles
  await bob.page.getByRole('button', { name: 'Collapse all' }).click();
  assert.equal(await alice.page.locator('.ProseMirror .yfm-cut.yfm-cut-open').count(), 1);
  await alice.page.reload();
  await alice.page.locator('[data-testid="page-editor"] .ProseMirror .yfm-cut').waitFor();
  assert.equal(await alice.page.locator('.ProseMirror .yfm-cut.yfm-cut-open').count(), 1);
  log('expand/collapse all work and are remembered');

  // 6. The markdown snapshot reaches `content`
  const snapshot = await waitFor(
    async () => {
      const { body } = await api('GET', `/pages/${pageId}`, admin);
      const { content } = body.item;
      return content.includes('offline bob') && content.includes('online alice') ? content : false;
    },
    'markdown snapshot saved',
    15000,
  );
  assert.match(snapshot, /{% cut "Cut title" %}/);
  assert.match(snapshot, /==highlighted==/);
  assert.match(snapshot, /^# Collab heading/m);
  log('markdown snapshot saved');

  // 7. A REST content change resets the live document
  const patchResponse = await api('PATCH', `/pages/${pageId}`, admin, {
    content: '# Replaced\n\nBy the API',
  });
  assert.equal(patchResponse.status, 200);
  await waitFor(
    async () => {
      const [a, b, v] = await Promise.all([
        editorText(alice.page),
        editorText(bob.page),
        editorText(victor.page),
      ]);
      return a.includes('By the API') && b === a && v === a && !a.includes('offline bob');
    },
    'clients rebuilt the document from the new content',
    15000,
  );
  log('REST reset rebuilt the document everywhere');

  if (process.env.SCREENSHOT_DIR) {
    await alice.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/alice.png` });
    await victor.page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/victor.png` });
  }

  log('ALL PASSED');
} catch (error) {
  console.error('[e2e] FAILED', error);
  process.exitCode = 1;
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
