import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebounce } from '@/hooks/useDebounce';

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the initial value immediately and debounces rapid updates', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) => useDebounce(value, delay),
      { initialProps: { value: '', delay: 300 } }
    );

    expect(result.current).toBe('');

    rerender({ value: 'd', delay: 300 });
    rerender({ value: 'du', delay: 300 });
    rerender({ value: 'dune', delay: 300 });

    // Value should still be the previous value before 300ms
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('');

    // Once 300ms elapses after the final change, only the latest value is emitted
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('dune');
  });
});
