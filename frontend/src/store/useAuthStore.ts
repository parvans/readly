import { create } from 'zustand';
import { authApi } from '@/lib/api';
import type { AuthUser } from '@/types';

interface AuthState {
  user: AuthUser | null;
  checked: boolean;
  loading: boolean;
  setUser: (user: AuthUser | null) => void;
  fetchMe: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  checked: false,
  loading: false,
  setUser: (user) => set({ user, checked: true }),
  fetchMe: async () => {
    set({ loading: true });
    try {
      const { user } = await authApi.me();
      set({ user, checked: true, loading: false });
      return user;
    } catch {
      set({ user: null, checked: true, loading: false });
      return null;
    }
  },
  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      set({ user: null, checked: true });
    }
  },
}));
