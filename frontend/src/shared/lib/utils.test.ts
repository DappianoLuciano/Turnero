import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('keeps a background color next to the striped background image', () => {
    expect(cn('bg-card bg-stripes', 'fixed')).toBe('bg-card bg-stripes fixed');
  });

  it('still lets a later background color win', () => {
    expect(cn('bg-card', 'bg-background')).toBe('bg-background');
  });
});
