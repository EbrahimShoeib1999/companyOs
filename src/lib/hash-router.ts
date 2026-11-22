'use client';

import * as React from 'react';

export interface RouteState {
  section: string;
  view: string;
  id?: string;
}

function parseHash(): RouteState {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query || '');
  const id = params.get('id') ?? (parts.length > 2 ? parts[2] : undefined);
  return {
    section: parts[0] || 'dashboard',
    view: parts[1] || 'main',
    id,
  };
}

export function navigate(section: string, view?: string, id?: string) {
  const path = [section, view ?? 'main', ...(id ? [id] : [])].join('/');
  window.location.hash = `/${path}${id ? '' : ''}`;
}

export function navigateId(section: string, view: string, id: string) {
  window.location.hash = `/${section}/${view}?id=${id}`;
}

export function useHashRoute(): [RouteState, (s: string, v?: string, id?: string) => void] {
  const [route, setRoute] = React.useState<RouteState>(() =>
    typeof window === 'undefined' ? { section: 'dashboard', view: 'main' } : parseHash(),
  );
  React.useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    if (!window.location.hash) window.location.hash = '/dashboard';
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const nav = React.useCallback((s: string, v?: string, id?: string) => navigate(s, v, id), []);
  return [route, nav];
}
