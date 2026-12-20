import { describe, expect, it } from 'vitest';
import { indexAtFraction, indexAtTime } from '../src/chart/overview.ts';

describe('overview strip mapping', () => {
  it('finds the first bar at or after a time', () => {
    const times = [10, 20, 30, 40];
    expect(indexAtTime(times, 5)).toBe(0);
    expect(indexAtTime(times, 20)).toBe(1);
    expect(indexAtTime(times, 25)).toBe(2);
    expect(indexAtTime(times, 99)).toBe(3);
    expect(indexAtTime([], 1)).toBe(0);
  });

  it('maps a pointer fraction to a clamped bar index', () => {
    expect(indexAtFraction(0, 101)).toBe(0);
    expect(indexAtFraction(0.5, 101)).toBe(50);
    expect(indexAtFraction(1.4, 101)).toBe(100);
    expect(indexAtFraction(-0.2, 101)).toBe(0);
    expect(indexAtFraction(0.5, 0)).toBe(0);
  });
});
