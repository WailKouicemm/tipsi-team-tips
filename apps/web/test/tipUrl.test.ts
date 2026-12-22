import { describe, expect, it } from 'vitest';
import { readTipId, withoutTipId, withTipId } from '../src/features/tip/tipUrl';

const TIP_ID = '3f2c8a1e-6b7d-4c2a-9e1f-0a1b2c3d4e5f';
const PAGE = 'https://tips.example/t/le-bistrot';

describe('tip id in the URL', () => {
  it('reads a valid tip id', () => {
    expect(readTipId(`?tip=${TIP_ID}`)).toBe(TIP_ID);
  });

  it('reads the tip id among other parameters', () => {
    expect(readTipId(`?table=4&tip=${TIP_ID}`)).toBe(TIP_ID);
  });

  it('gives null when there is no tip id', () => {
    expect(readTipId('')).toBeNull();
    expect(readTipId('?table=4')).toBeNull();
  });

  it.each([
    ['an empty value', '?tip='],
    ['a word', '?tip=abc'],
    ['a truncated id', '?tip=3f2c8a1e-6b7d-4c2a-9e1f'],
    ['an id with extra characters', `?tip=${TIP_ID}x`],
    ['a script', '?tip=<script>'],
  ])('ignores an invalid tip id: %s', (_case, search) => {
    expect(readTipId(search)).toBeNull();
  });

  it('adds the tip id to the page address', () => {
    expect(withTipId(PAGE, TIP_ID)).toBe(`/t/le-bistrot?tip=${TIP_ID}`);
  });

  it('keeps the other parameters when adding the tip id', () => {
    expect(withTipId(`${PAGE}?table=4`, TIP_ID)).toBe(`/t/le-bistrot?table=4&tip=${TIP_ID}`);
  });

  it('replaces an older tip id instead of adding a second one', () => {
    expect(withTipId(`${PAGE}?tip=old`, TIP_ID)).toBe(`/t/le-bistrot?tip=${TIP_ID}`);
  });

  it('removes the tip id and leaves a clean address', () => {
    expect(withoutTipId(`${PAGE}?tip=${TIP_ID}`)).toBe('/t/le-bistrot');
  });

  it('keeps the other parameters when removing the tip id', () => {
    expect(withoutTipId(`${PAGE}?table=4&tip=${TIP_ID}`)).toBe('/t/le-bistrot?table=4');
  });
});
