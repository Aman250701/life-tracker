import { describe, expect, it } from 'vitest';
import { toCsv } from './backup';

describe('backup CSV helper', () => {
  it('properly escapes commas, quotes, and newlines per RFC 4180', () => {
    const csv = toCsv(
      ['title', 'note'],
      [
        ['Hello, world', 'Line 1\nLine 2'],
        ['Quoted "text"', null],
      ],
    );
    expect(csv).toBe(
      'title,note\r\n"Hello, world","Line 1\nLine 2"\r\n"Quoted ""text""",',
    );
  });
});
