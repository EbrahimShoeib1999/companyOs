'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Globe, Loader2, Moon, Sparkles, Sun } from 'lucide-react';
import { useSession, useUi } from '@/stores/session';
import { api, ApiError } from '@/lib/api';
import { useT, useDocumentDirection } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SessionUser } from '@/lib/types';

export default function LoginView(_props: { onLoggedIn: () => void }) {
  const t = useT();
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const lang = useUi((s) => s.lang);
  const setLang = useUi((s) => s.setLang);
  const setSession = useSession((s) => s.setSession);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  useDocumentDirection();

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await api.post<{ token: string; user: SessionUser }>('/auth/login', { email, password });
      setSession(data.token, data.user);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'INVALID_CREDENTIALS' ? t('auth.error') : t('common.apiError'));
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    setEmail('ceo@ofuq.dev');
    setPassword('Demo#2026');
  }

  return (
    <div className="os-backdrop relative flex min-h-screen items-center justify-center p-4" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="absolute top-4 end-4 flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="Language">
          <Globe className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Theme">
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="glass-strong relative z-10 w-full max-w-md rounded-2xl p-8 shadow-2xl"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-lime-500/25">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold">{t('app.name')}</h1>
            <p className="text-xs text-muted-foreground">{t('app.tagline')}</p>
          </div>
        </div>

        <h2 className="text-xl font-bold">{t('auth.welcome')}</h2>
        <p className="mb-6 mt-1 text-sm text-muted-foreground">{t('auth.subtitle')}</p>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input id="email" type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ceo@ofuq.dev" autoComplete="email" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t('auth.password')}</Label>
            <Input id="password" type="password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
            {t('auth.login')}
          </Button>
        </form>

        <div className="mt-4 rounded-lg border border-dashed p-3 text-center">
          <p className="mb-2 text-[11px] text-muted-foreground">{t('auth.demoHint')}</p>
          <Button type="button" variant="secondary" size="sm" onClick={fillDemo}>
            {t('auth.fillDemo')}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
