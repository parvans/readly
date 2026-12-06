import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/login/page';
import { GOOGLE_OAUTH_URL, authApi } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
  useSearchParams: () => currentSearchParams,
}));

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

describe('LoginPage OAuth 2.0 + Email Auth', () => {
  beforeEach(() => {
    pushMock.mockReset();
    replaceMock.mockReset();
    currentSearchParams = new URLSearchParams();
    useAuthStore.setState({ user: null, checked: true, loading: false });
    vi.restoreAllMocks();
  });

  it('renders Continue with Google button on Sign In and Register tabs and navigates to OAuth endpoint', async () => {
    vi.spyOn(authApi, 'providers').mockResolvedValue({ google: true });
    const assignMock = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignMock },
    });

    render(<LoginPage />);

    const googleButton = await screen.findByRole('button', { name: /continue with google/i });
    expect(googleButton).toBeInTheDocument();

    fireEvent.click(googleButton);
    expect(assignMock).toHaveBeenCalledWith(GOOGLE_OAUTH_URL);

    // Switch to Register tab and confirm Google OAuth button remains visible
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
  });

  it('displays clear OAuth callback errors from query parameters', async () => {
    vi.spyOn(authApi, 'providers').mockResolvedValue({ google: true });
    currentSearchParams = new URLSearchParams('error=oauth_unverified_email');

    render(<LoginPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/verified to sign in/i);
  });

  it('shows configuration message when Google OAuth is disabled on the backend', async () => {
    vi.spyOn(authApi, 'providers').mockResolvedValue({ google: false });
    const assignMock = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignMock },
    });

    render(<LoginPage />);

    expect(
      await screen.findByText(/google oauth requires server configuration/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(assignMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/not configured/i);
  });

  it('still allows email/password login alongside Google OAuth', async () => {
    vi.spyOn(authApi, 'providers').mockResolvedValue({ google: true });
    const loginSpy = vi
      .spyOn(authApi, 'login')
      .mockResolvedValue({ user: { id: 'u1', email: 'reader@example.com' } });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'reader@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('At least 8 characters'), {
      target: { value: 'password123' },
    });
    const submitButton = screen
      .getAllByRole('button', { name: 'Sign In' })
      .find((btn) => btn.getAttribute('type') === 'submit');
    expect(submitButton).toBeDefined();
    fireEvent.click(submitButton!);

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('reader@example.com', 'password123');
      expect(pushMock).toHaveBeenCalledWith('/dashboard');
    });
  });
});
