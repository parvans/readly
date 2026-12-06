import { create } from 'zustand';
import type { ReadingState, ThemePreference } from '@/types';

export interface DashboardFilters {
  q: string;
  categoryId: string;
  shelfId: string;
  readingState: ReadingState | '';
  availability: 'AVAILABLE' | 'LENT_OUT' | '';
}

interface UIState {
  theme: ThemePreference;
  viewMode: 'grid' | 'list';
  selectedBookId: string | null;
  isAddBookOpen: boolean;
  filters: DashboardFilters;
  setTheme: (theme: ThemePreference) => void;
  setViewMode: (viewMode: 'grid' | 'list') => void;
  openBookDrawer: (bookId: string) => void;
  closeBookDrawer: () => void;
  setAddBookOpen: (open: boolean) => void;
  setFilter: <K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) => void;
  resetFilters: () => void;
}

const defaultFilters: DashboardFilters = {
  q: '',
  categoryId: '',
  shelfId: '',
  readingState: '',
  availability: '',
};

export const useUIStore = create<UIState>((set) => ({
  theme: 'system',
  viewMode: 'grid',
  selectedBookId: null,
  isAddBookOpen: false,
  filters: defaultFilters,
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('readly_theme', theme);
    }
    set({ theme });
  },
  setViewMode: (viewMode) => set({ viewMode }),
  openBookDrawer: (bookId) => set({ selectedBookId: bookId }),
  closeBookDrawer: () => set({ selectedBookId: null }),
  setAddBookOpen: (isAddBookOpen) => set({ isAddBookOpen }),
  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),
  resetFilters: () => set({ filters: defaultFilters }),
}));
