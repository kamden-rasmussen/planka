import {
  applyEditorOpenCuts,
  collectEditorOpenCuts,
  getEditorCutKeys,
  isSameCuts,
} from './cut-state-plugin';

jest.mock(
  '@gravity-ui/markdown-editor/pm/state',
  () => ({ Plugin: function Plugin() {}, PluginKey: function PluginKey() {} }),
  {
    virtual: true,
  },
);

// Minimal DOM (the client has no jsdom): only the single-class selectors the plugin uses
class Node {
  constructor(className, children = [], text = '') {
    this.classes = new Set(className.split(' ').filter(Boolean));
    this.children = children;
    this.text = text;
    this.parentElement = null;
    children.forEach((child) => {
      child.parentElement = this; // eslint-disable-line no-param-reassign
    });
    this.classList = {
      contains: (name) => this.classes.has(name),
      toggle: (name, force) => (force ? this.classes.add(name) : this.classes.delete(name)),
    };
  }

  get textContent() {
    return this.text + this.children.map((child) => child.textContent).join('');
  }

  matches(selector) {
    return this.classes.has(selector.slice(1));
  }

  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  closest(selector) {
    let node = this;
    while (node && !node.matches(selector)) node = node.parentElement;
    return node;
  }
}

// Same structure as Gravity's cut node views: .yfm-cut > .yfm-cut-title > inner, .yfm-cut-content
const cut = (title, ...children) =>
  new Node('yfm-cut', [
    new Node('yfm-cut-title', [new Node('g-md-yfm-cut-title-inner', [], title)]),
    new Node('yfm-cut-content', children),
  ]);

const render = (...children) => new Node('root', children);

describe('cut-state-plugin', () => {
  // Keys must match the mobile app (markdown.ts cutKey): title path, "#n" for repeated sibling titles
  test('keys follow title paths with sibling occurrences', () => {
    const root = render(
      cut('Opening'),
      cut(
        ' Ward Business ',
        new Node('p', [], 'x'),
        cut('Ordinations', cut('Teacher')),
        cut('Releases'),
      ),
      cut('Program'),
      cut('Program'),
    );

    expect(Array.from(getEditorCutKeys(root).values())).toEqual([
      'Opening',
      'Ward Business',
      'Ward Business/Ordinations',
      'Ward Business/Ordinations/Teacher',
      'Ward Business/Releases',
      'Program',
      'Program#1',
    ]);
  });

  test('apply and collect round-trip', () => {
    const root = render(cut('A', cut('B')), cut('C'));

    applyEditorOpenCuts(root, ['A', 'A/B', 'missing']);
    expect(collectEditorOpenCuts(root)).toEqual(['A', 'A/B']);

    applyEditorOpenCuts(root, ['C']);
    expect(collectEditorOpenCuts(root)).toEqual(['C']);
  });

  test('isSameCuts ignores order', () => {
    expect(isSameCuts(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(isSameCuts(['a'], ['a', 'b'])).toBe(false);
  });
});
