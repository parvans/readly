import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LandingPage from '@/app/page';
import { useAuthStore } from '@/store/useAuthStore';

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('LandingPage with BookshelfMatrixCanvas', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, checked: true, loading: false });

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const mockCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      createRadialGradient: vi.fn(() => ({
        addColorStop: vi.fn(),
      })),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      roundRect: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
  });

  it('renders landing hero, footer, and responds cleanly to pointer movement', () => {
    const { unmount } = render(<LandingPage />);

    expect(
      screen.getByRole('heading', { name: /every physical book you own, cleanly indexed/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/© 2026 Readly · Build by Parvan S/i)).toBeInTheDocument();

    fireEvent(window, new MouseEvent('pointermove', { clientX: 200, clientY: 160 }));
    fireEvent(window, new MouseEvent('pointermove', { clientX: 260, clientY: 210 }));
    fireEvent(window, new MouseEvent('pointerdown', { clientX: 260, clientY: 210 }));
    unmount();
  });
});
