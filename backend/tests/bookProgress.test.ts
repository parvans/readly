import { describe, expect, it } from 'vitest';
import { deriveBookProgress } from '../src/utils/bookProgress.js';

describe('deriveBookProgress', () => {
  it('returns NOT_STARTED and 0% when currentPage is 0', () => {
    expect(deriveBookProgress(0, 320)).toEqual({
      readingState: 'NOT_STARTED',
      percentComplete: 0,
    });
  });

  it('returns IN_PROGRESS for pages between 1 and totalPages - 1', () => {
    expect(deriveBookProgress(1, 200)).toEqual({
      readingState: 'IN_PROGRESS',
      percentComplete: 1,
    });
    expect(deriveBookProgress(100, 200)).toEqual({
      readingState: 'IN_PROGRESS',
      percentComplete: 50,
    });
    expect(deriveBookProgress(199, 200)).toEqual({
      readingState: 'IN_PROGRESS',
      percentComplete: 100,
    });
  });

  it('returns COMPLETED and 100% when currentPage equals totalPages', () => {
    expect(deriveBookProgress(350, 350)).toEqual({
      readingState: 'COMPLETED',
      percentComplete: 100,
    });
  });

  it('clamps out-of-range values safely', () => {
    expect(deriveBookProgress(-5, 100)).toEqual({
      readingState: 'NOT_STARTED',
      percentComplete: 0,
    });
    expect(deriveBookProgress(150, 100)).toEqual({
      readingState: 'COMPLETED',
      percentComplete: 100,
    });
  });
});
