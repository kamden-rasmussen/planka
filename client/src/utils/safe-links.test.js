import * as Y from 'yjs';

import { installLinkGuard, safeLinksExtension, sanitizeDomOutput } from './safe-links';

const BAD = ' JaVaScript:alert(document.cookie)';

// The link of an update as another writer sends it: formatting of a Y.XmlText
const receiveLinkHref = (href) => {
  const remote = new Y.Doc();
  const paragraph = new Y.XmlElement('paragraph');
  const text = new Y.XmlText();
  text.insert(0, 'click me', { link: { href } });
  paragraph.insert(0, [text]);
  remote.getXmlFragment('prosemirror').push([paragraph]);

  const doc = new Y.Doc();
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(remote));

  return doc.getXmlFragment('prosemirror').get(0).get(0).toDelta()[0].attributes.link;
};

const renderLink = (attrs) => {
  let spec = { toDOM: (mark) => ['a', mark.attrs] }; // as Gravity's link mark renders

  safeLinksExtension({
    overrideMarkSpec: (name, override) => {
      spec = override(spec);
    },
    overrideNodeSpec: () => {
      throw new Error('not registered');
    },
  });

  return spec.toDOM({ attrs });
};

test('another kind of link in a remote update is rendered without a target', () => {
  const attrs = receiveLinkHref(BAD);

  expect(attrs.href).toBe(BAD); // the document keeps it, the page does not
  expect(renderLink(attrs)).toEqual(['a', {}]);
  expect(renderLink(receiveLinkHref('https://example.com'))).toEqual([
    'a',
    { href: 'https://example.com' },
  ]);
});

test('also in nested parts of the output', () => {
  expect(sanitizeDomOutput(['div', { class: 'x' }, ['a', { href: BAD, title: 't' }, 0]])).toEqual([
    'div',
    { class: 'x' },
    ['a', { title: 't' }, 0],
  ]);
});

describe('link guard', () => {
  const handlers = {};

  beforeAll(() => {
    installLinkGuard({
      addEventListener: (type, handler, isCapture) => {
        expect(isCapture).toBe(true);
        handlers[type] = handler;
      },
    });
  });

  const fire = (type, href, { isContent = true } = {}) => {
    const attributes = new Map([['href', href]]);
    const link = {
      hasAttribute: (name) => attributes.has(name),
      getAttribute: (name) => attributes.get(name),
      removeAttribute: (name) => attributes.delete(name),
      closest: () => (isContent ? {} : null),
    };
    const event = { type, target: { closest: () => link }, preventDefault: jest.fn() };

    handlers[type](event);

    return { event, href: attributes.get('href') };
  };

  test.each(['click', 'auxclick'])('cancels %s on a script link, anywhere', (type) => {
    const result = fire(type, BAD, { isContent: false });

    expect(result.event.preventDefault).toHaveBeenCalled();
    expect(result.href).toBeUndefined();
  });

  test('disarms it before a context menu, without swallowing the event', () => {
    const result = fire('pointerdown', BAD);

    expect(result.event.preventDefault).not.toHaveBeenCalled();
    expect(result.href).toBeUndefined();
  });

  test('refuses other schemes in content only', () => {
    expect(fire('click', 'intent://x').event.preventDefault).toHaveBeenCalled();
    expect(
      fire('click', 'blob:http://a/1', { isContent: false }).event.preventDefault,
    ).not.toHaveBeenCalled();
    expect(fire('click', '/cards/1').href).toBe('/cards/1');
  });
});
