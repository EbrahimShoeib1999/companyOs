'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SessionUser } from '@/lib/types';

interface SessionState {
  token: string | null;
  user: SessionUser | null;
  setSession: (token: string, user: SessionUser) => void;
  clearSession: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: (token, user) => set({ token, user }),
      clearSession: () => set({ token: null, user: null }),
    }),
    { name: 'coos-session' },
  ),
);

interface UiState {
  theme: 'dark' | 'light';
  lang: 'ar' | 'en';
  sidebarOpen: boolean;
  setTheme: (t: 'dark' | 'light') => void;
  setLang: (l: 'ar' | 'en') => void;
  toggleSidebar: () => void;
  setSidebar: (v: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: 'dark',
      lang: 'ar',
      sidebarOpen: true,
      setTheme: (theme) => set({ theme }),
      setLang: (lang) => set({ lang }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebar: (sidebarOpen) => set({ sidebarOpen }),
    }),
    { name: 'coos-ui' },
  ),
);
