import { isReferencePath } from './reference-plugin';

describe('isReferencePath', () => {
  it('matches card and board paths', () => {
    expect(isReferencePath('/cards/123')).toBe(true);
    expect(isReferencePath('/planka/boards/123', '/planka')).toBe(true);
  });

  it('ignores other links', () => {
    expect(isReferencePath('/pages/123')).toBe(false);
    expect(isReferencePath('https://example.com/cards/123')).toBe(false);
    expect(isReferencePath('/cards/123', '/planka')).toBe(false);
    expect(isReferencePath(null)).toBe(false);
  });
});
