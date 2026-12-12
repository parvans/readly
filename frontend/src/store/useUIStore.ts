import { create } from 'zustand';
import type { BookStatus, ReadingState, ThemePreference } from '@/types';

export interface DashboardFilters {
  q: string;
  categoryId: string;
  shelfId: string;
  readingState: ReadingState | '';
  availability: BookStatus | '';
}

interface UIState {
  theme: ThemePreference;
  viewMode: 'grid' | 'list';
  selectedBookId: string | null;
  isAddBookOpen: boolean;
  startAddBookInScanMode: boolean;
  filters: DashboardFilters;
  page: number;
  setTheme: (theme: ThemePreference) => void;
  setViewMode: (viewMode: 'grid' | 'list') => void;
  openBookDrawer: (bookId: string) => void;
  closeBookDrawer: () => void;
  setAddBookOpen: (open: boolean, scanMode?: boolean) => void;
  setFilter: <K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) => void;
  setPage: (page: number) => void;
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
  theme: 'light',
  viewMode: 'grid',
  selectedBookId: null,
  isAddBookOpen: false,
  startAddBookInScanMode: false,
  filters: defaultFilters,
  page: 1,
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('readly_theme', theme);
    }
    set({ theme });
  },
  setViewMode: (viewMode) => set({ viewMode }),
  openBookDrawer: (bookId) => set({ selectedBookId: bookId }),
  closeBookDrawer: () => set({ selectedBookId: null }),
  setAddBookOpen: (isAddBookOpen, scanMode = false) =>
    set({
      isAddBookOpen,
      startAddBookInScanMode: isAddBookOpen ? scanMode : false,
    }),
  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
      page: 1,
    })),
  setPage: (page) => set({ page: Math.max(1, page) }),
  resetFilters: () => set({ filters: defaultFilters, page: 1 }),
}));
