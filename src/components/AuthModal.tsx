import React, { useState, useEffect } from 'react';
import { X, User, Crown, ShieldCheck, Lock, Loader2, AlertCircle } from 'lucide-react';
import { UserProfile } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  isPremium: boolean;
  onSuccess: (user: UserProfile, token?: string) => void;
  onLogout: () => void;
  onOpenPremium: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  isPremium,
  onSuccess,
  onLogout,
  onOpenPremium,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [setupNotice, setSetupNotice] = useState<{
    provider: 'google' | 'apple';
    message: string;
    callbackUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setOauthLoading(null);
      setAuthError(null);
      setSetupNotice(null);
      return;
    }

    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin || '';
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setOauthLoading(null);
        setAuthError('Не удалось завершить вход через внешний аккаунт. Попробуйте ещё раз.');
        return;
      }

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        try {
          let loggedUser: UserProfile | null = null;
          let sessionToken: string | undefined;

          if (event.data.exchangeCode) {
            const exRes = await fetch('/api/auth/exchange', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'MB-UNIVERSE',
              },
              credentials: 'include',
              body: JSON.stringify({ exchangeCode: event.data.exchangeCode }),
            });
            if (exRes.ok) {
              const exData = await exRes.json();
              loggedUser = exData.user || null;
              sessionToken = exData.token || undefined;
            }
          }

          if (!loggedUser) {
            const meRes = await fetch('/api/auth/me', { credentials: 'include' });
            if (meRes.ok) {
              const meData = await meRes.json();
              loggedUser = meData.user || null;
            }
          }

          if (loggedUser) {
            localStorage.setItem('mb_universe_user', JSON.stringify(loggedUser));
            onSuccess(loggedUser, sessionToken);
            setOauthLoading(null);
            onClose();
          } else {
            setOauthLoading(null);
            setAuthError('Сессия не найдена после авторизации. Повторите попытку.');
          }
        } catch {
          setOauthLoading(null);
          setAuthError('Ошибка сети при завершении входа.');
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isOpen, onSuccess, onClose]);

  if (!isOpen) return null;

  const handleOAuthLogin = async (provider: 'google' | 'apple') => {
    setAuthError(null);
    setSetupNotice(null);
    setOauthLoading(provider);

    try {
      const res = await fetch(`/api/auth/${provider}/url`, { credentials: 'include' });
      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      if (!data) {
        setOauthLoading(null);
        setAuthError(
          `Сервер вернул неожиданный ответ (HTTP ${res.status}). Подождите пару секунд и повторите.`
        );
        return;
      }

      if (!res.ok || data.configured === false || !data?.url) {
        setOauthLoading(null);
        setSetupNotice({
          provider,
          message:
            data?.error ||
            `Вход через ${provider === 'google' ? 'Google' : 'Apple'} требует настройки OAuth-учётных данных на сервере.`,
          callbackUrl: data?.callbackUrl,
        });
        return;
      }

      const width = 520;
      const height = 660;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

      const popup = window.open(
        data.url,
        `mb_universe_${provider}_auth`,
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );

      if (!popup) {
        setOauthLoading(null);
        setAuthError('Браузер заблокировал всплывающее окно. Разрешите pop-up и нажмите ещё раз.');
        return;
      }

      const pollTimer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(pollTimer);
          setOauthLoading((cur) => (cur === provider ? null : cur));
        }
      }, 600);
    } catch {
      setOauthLoading(null);
      setAuthError('Сервер перезагружается или недоступен. Обновите страницу через 2 секунды.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSetupNotice(null);
    setEmailLoading(true);

    const displayName =
      mode === 'register' && name.trim()
        ? name.trim()
        : email.split('@')[0] || 'Отаку';

    try {
      const res = await fetch('/api/auth/email', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MB-UNIVERSE',
        },
        body: JSON.stringify({ email: email.trim(), name: displayName }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user) {
        setAuthError(data?.error || 'Не удалось выполнить вход. Проверьте Email.');
        setEmailLoading(false);
        return;
      }

      localStorage.setItem('mb_universe_user', JSON.stringify(data.user));
      onSuccess(data.user, data.token);
      setEmailLoading(false);
      onClose();
    } catch {
      setEmailLoading(false);
      setAuthError('Сервер авторизации временно недоступен. Попробуйте ещё раз.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-md bg-[#111420] border border-white/10 rounded-3xl p-6 sm:p-7 relative shadow-2xl max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {currentUser ? (
          <div className="text-center py-4">
            <div className={`w-20 h-20 mx-auto rounded-3xl overflow-hidden shadow-xl mb-4 ring-4 ${isPremium ? 'ring-amber-400' : 'ring-purple-500/40'}`}>
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <h3 className="text-xl font-black text-white flex items-center justify-center gap-2 flex-wrap">
              <span>{currentUser.name}</span>
              {isPremium && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md shadow-amber-500/30">
                  <Crown className="w-3.5 h-3.5 fill-slate-950" />
                  VIP
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-1 flex items-center justify-center gap-1.5">
              <span>{currentUser.email || 'Аккаунт подключён'}</span>
              {currentUser.provider && currentUser.provider !== 'email' && (
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold uppercase text-slate-300">
                  {currentUser.provider === 'google' ? 'Google' : 'Apple'}
                </span>
              )}
            </p>

            <div className="my-6 p-4 rounded-2xl bg-white/5 border border-white/5 grid grid-cols-2 gap-2 text-center text-xs">
              <div>
                <span className="text-slate-400 block mb-1">Качество</span>
                <span className={`font-black text-sm ${isPremium ? 'text-amber-400' : 'text-slate-200'}`}>
                  {isPremium ? '1080p Full HD' : 'До 720p HD'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-1">Статус</span>
                {isPremium ? (
                  <span className="text-amber-300 font-black flex items-center justify-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> VIP • Без рекламы
                  </span>
                ) : (
                  <span className="text-slate-400 font-bold flex items-center justify-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> Базовый
                  </span>
                )}
              </div>
            </div>

            {!isPremium && (
              <button
                onClick={() => {
                  onClose();
                  onOpenPremium();
                }}
                className="w-full mb-3 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 hover:from-amber-400 hover:to-purple-500 text-white font-black text-xs shadow-lg shadow-purple-600/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Активировать VIP-промокод (30 дней)</span>
              </button>
            )}

            <button
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold transition-colors cursor-pointer"
            >
              Выйти из аккаунта
            </button>
          </div>
        ) : (
          <div>
            <div className="text-center mb-5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-purple-600/20 text-purple-400 flex items-center justify-center mb-3">
                <User className="w-6 h-6" />
              </div>
              <h3 className="text-2xl font-black text-white">
                {mode === 'login' ? 'Вход в MB UNIVERSE' : 'Регистрация'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Войдите через Google, Apple ID или Email
              </p>
            </div>

            {/* Social OAuth Buttons (Google & Apple) */}
            <div className="space-y-2.5 mb-5">
              <button
                type="button"
                onClick={() => handleOAuthLogin('google')}
                disabled={oauthLoading !== null}
                className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-3 shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
              >
                {oauthLoading === 'google' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                ) : (
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                )}
                <span>Войти через Google</span>
              </button>

              <button
                type="button"
                onClick={() => handleOAuthLogin('apple')}
                disabled={oauthLoading !== null}
                className="w-full py-3 px-4 rounded-2xl bg-black hover:bg-zinc-900 text-white border border-white/15 font-bold text-xs flex items-center justify-center gap-3 shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
              >
                {oauthLoading === 'apple' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <svg className="w-4 h-4 flex-shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                  </svg>
                )}
                <span>Войти через Apple</span>
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {setupNotice && (
              <div className="mb-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-100 text-[11px] space-y-1.5">
                <p className="font-bold text-amber-300">{setupNotice.message}</p>
                {setupNotice.callbackUrl && (
                  <p className="text-slate-300 break-all">
                    Callback URL:{' '}
                    <code className="px-1.5 py-0.5 rounded bg-black/50 text-amber-200 font-mono text-[10px]">
                      {setupNotice.callbackUrl}
                    </code>
                  </p>
                )}
              </div>
            )}

            <div className="relative flex items-center my-4">
              <div className="flex-grow border-t border-white/10" />
              <span className="px-3 text-[11px] text-slate-500 font-semibold uppercase tracking-wider">
                или через Email
              </span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                    Никнейм
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Например: Сатору Годжо"
                    className="w-full px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-white text-xs placeholder-slate-500 outline-none focus:border-purple-500 transition-colors"
                    required
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-white text-xs placeholder-slate-500 outline-none focus:border-purple-500 transition-colors"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={emailLoading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs shadow-lg shadow-purple-600/30 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {emailLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'login' ? 'Войти' : 'Создать профиль'}</span>
              </button>
            </form>

            <div className="mt-5 text-center">
              <button
                onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
                className="text-xs text-purple-400 hover:text-purple-300 font-semibold cursor-pointer"
              >
                {mode === 'login'
                  ? 'Впервые у нас? Зарегистрируйтесь'
                  : 'Уже есть профиль? Войти'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
