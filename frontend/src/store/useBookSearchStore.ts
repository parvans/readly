import { create } from 'zustand';
import { ApiError, wishlistApi } from '@/lib/api';
import type { WishlistSearchCandidate } from '@/types';

let activeController: AbortController | null = null;
let nextRequestSeq = 0;

function abortInFlightSearch() {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
}

interface BookSearchState {
  query: string;
  submittedQuery: string;
  results: WishlistSearchCandidate[] | null;
  isSearching: boolean;
  error: string;
  setQuery: (nextQuery: string) => void;
  startSearch: (rawQuery: string) => Promise<void>;
  cancelSearch: () => void;
  clearSearch: () => void;
  markCandidateSaved: (title: string, author: string) => void;
  markCandidateInLibrary: (title: string) => void;
}

export const useBookSearchStore = create<BookSearchState>((set, get) => ({
  query: '',
  submittedQuery: '',
  results: null,
  isSearching: false,
  error: '',

  setQuery: (nextQuery) => {
    set({ query: nextQuery });
    if (nextQuery.trim().length === 0) {
      // Clearing the search input immediately aborts active searches and resets loading
      nextRequestSeq += 1;
      abortInFlightSearch();
      set({
        submittedQuery: '',
        results: null,
        isSearching: false,
        error: '',
      });
    }
  },

  cancelSearch: () => {
    nextRequestSeq += 1;
    abortInFlightSearch();
    set({
      submittedQuery: '',
      results: null,
      isSearching: false,
      error: '',
    });
  },

  clearSearch: () => {
    nextRequestSeq += 1;
    abortInFlightSearch();
    set({
      query: '',
      submittedQuery: '',
      results: null,
      isSearching: false,
      error: '',
    });
  },

  startSearch: async (rawQuery) => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      set({
        query: rawQuery,
        error: 'Enter at least 2 characters to search for books.',
        isSearching: false,
      });
      return;
    }

    abortInFlightSearch();
    const requestSeq = ++nextRequestSeq;
    const controller = new AbortController();
    activeController = controller;

    set({
      query: trimmed,
      submittedQuery: trimmed,
      isSearching: true,
      error: '',
    });

    try {
      const res = await wishlistApi.search(trimmed, controller.signal);
      if (requestSeq !== nextRequestSeq || controller.signal.aborted) {
        return;
      }
      activeController = null;
      set({
        results: res.results,
        isSearching: false,
        error: '',
      });
    } catch (err) {
      if (
        requestSeq !== nextRequestSeq ||
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        return;
      }
      activeController = null;
      set({
        isSearching: false,
        error: err instanceof ApiError ? err.message : 'AI book search failed',
      });
    }
  },

  markCandidateSaved: (title, author) => {
    const current = get().results;
    if (!current) return;
    set({
      results: current.map((entry) =>
        entry.title === title && entry.author === author
          ? { ...entry, alreadyInWishlist: true }
          : entry
      ),
    });
  },

  markCandidateInLibrary: (title) => {
    const current = get().results;
    if (!current) return;
    const lower = title.toLowerCase();
    set({
      results: current.map((entry) =>
        entry.title.toLowerCase() === lower
          ? { ...entry, alreadyInLibrary: true, alreadyInWishlist: false }
          : entry
      ),
    });
  },
}));
