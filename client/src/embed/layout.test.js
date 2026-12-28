import { getCaretScrollDelta, getViewportBox, isArrowTap, isCompactHeight } from './layout';

test('follows the visual viewport, above the keyboard', () => {
  expect(getViewportBox({ visualViewport: { offsetTop: 40.4, height: 399.6 } })).toEqual({
    top: 40,
    height: 400,
  });
  expect(getViewportBox({ innerHeight: 700 })).toEqual({ top: 0, height: 700 });
});

test('is compact with little height only', () => {
  expect(isCompactHeight(190)).toBe(true);
  expect(isCompactHeight(400)).toBe(false);
});

test('scrolls the caret into the editor area', () => {
  const container = { top: 100, bottom: 400 };

  expect(getCaretScrollDelta({ top: 200, bottom: 220 }, container)).toBe(0);
  expect(getCaretScrollDelta({ top: 500, bottom: 520 }, container)).toBe(144);
  expect(getCaretScrollDelta({ top: 50, bottom: 70 }, container)).toBe(-74);
});

test('keeps no margin when there is no room for it', () => {
  expect(getCaretScrollDelta({ top: 130, bottom: 150 }, { top: 100, bottom: 120 })).toBe(30);
});

test('recognises a tap on the arrow, not a scroll or a tap on the title', () => {
  const title = { left: 20 };

  expect(isArrowTap({ x: 30, y: 50 }, { x: 31, y: 52 }, title)).toBe(true);
  expect(isArrowTap({ x: 30, y: 50 }, { x: 30, y: 90 }, title)).toBe(false);
  expect(isArrowTap({ x: 200, y: 50 }, { x: 200, y: 50 }, title)).toBe(false);
});
