import React, { useState } from 'react';
import {
  Crown,
  Check,
  Tag,
  CheckCircle2,
  Sparkles,
  Tv,
  ShieldOff,
  Zap,
  Lock,
  UserCheck,
  LogIn,
  CalendarClock,
  Hourglass,
  Radio,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { UserProfile } from '../types';

interface PremiumViewProps {
  currentUser?: UserProfile | null;
  isPremium?: boolean;
  expiresAt?: string | null;
  remainingDays?: number;
  onRedeemPromo: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onRequireAuth?: () => void;
}

export const PremiumView: React.FC<PremiumViewProps> = ({
  currentUser = null,
  isPremium = false,
  expiresAt = null,
  remainingDays = 0,
  onRedeemPromo,
  onRequireAuth,
}) => {
  const [promoCode, setPromoCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSuccessModal, setIsSuccessModal] = useState(false);

  const perks = [
    {
      icon: Zap,
      text: 'Автоматическое отключение Kodik API и переход на скоростные VIP API без рекламы',
    },
    {
      icon: Tv,
      text: 'Качество 1080p Full HD во всех доступных релизах и приоритетная загрузка потоков',
    },
    {
      icon: ShieldOff,
      text: 'Полное отсутствие видеорекламы перед сериями и внутри плеера',
    },
    {
      icon: Sparkles,
      text: 'Серверный контроль подписки на 30 дней с автоматическим возвратом к Kodik по окончании срока',
    },
    {
      icon: Crown,
      text: 'Золотой статус VIP возле вашего имени в шапке и профиле',
    },
  ];

  const computedDays = React.useMemo(() => {
    if (!isPremium) return 0;
    if (typeof remainingDays === 'number' && remainingDays > 0) return remainingDays;
    if (expiresAt) {
      const diff = Date.parse(expiresAt) - Date.now();
      return diff > 0 ? Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000))) : 0;
    }
    return 0;
  }, [isPremium, remainingDays, expiresAt]);

  const formattedExpiry = React.useMemo(() => {
    if (!isPremium || !expiresAt) return 'Не активна';
    const ts = Date.parse(expiresAt);
    if (Number.isNaN(ts)) return 'Не активна';
    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  }, [isPremium, expiresAt]);

  const handleSubmitPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentUser) {
      if (onRequireAuth) onRequireAuth();
      setFeedback({ type: 'error', text: 'Сначала войдите в аккаунт для активации VIP-промокода.' });
      return;
    }

    const cleaned = promoCode.trim().toUpperCase();
    if (!cleaned) {
      setFeedback({ type: 'error', text: 'Введите промокод.' });
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await onRedeemPromo(cleaned);
      if (result.ok) {
        setPromoCode('');
        setFeedback({
          type: 'success',
          text: result.message || 'VIP-подписка на 30 дней успешно активирована!',
        });
        setIsSuccessModal(true);
      } else {
        setFeedback({
          type: 'error',
          text: result.message || 'Не удалось активировать промокод.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-6 sm:py-10 px-3 sm:px-4 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-black uppercase tracking-wider">
          <Crown className="w-3.5 h-3.5" />
          <span>MB UNIVERSE VIP 2.0</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
          VIP-подписка на 30 дней
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
          Активируйте уникальный одноразовый промокод, чтобы автоматически отключить Kodik и перейти на VIP API без рекламы в 1080p.
        </p>
      </div>

      {/* Account Requirement / Active Account Banner */}
      {!currentUser ? (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center flex-shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-black text-white">
                Войдите в аккаунт для активации VIP
              </div>
              <div className="text-xs text-amber-200/80">
                Подписка проверяется на сервере и привязывается к конкретному аккаунту.
              </div>
            </div>
          </div>
          <button
            onClick={() => onRequireAuth && onRequireAuth()}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer whitespace-nowrap"
          >
            Войти в аккаунт
          </button>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-slate-300 min-w-0">
            <UserCheck className="w-4 h-4 text-purple-400 flex-shrink-0" />
            <span className="truncate">
              Аккаунт:{' '}
              <strong className="text-white">{currentUser.name}</strong>
              {currentUser.email ? <span className="text-slate-400"> ({currentUser.email})</span> : null}
            </span>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-lg font-black text-[10px] uppercase flex-shrink-0 ${
              isPremium
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            {isPremium ? 'VIP активен' : 'Базовый'}
          </span>
        </div>
      )}

      {/* Subscription Status & Remaining Time Card */}
      <div className="rounded-3xl bg-gradient-to-b from-[#1a1630] to-[#110e20] text-white shadow-2xl p-5 sm:p-7 border border-purple-500/30 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Статус подписки
            </span>
            <div className="flex items-center gap-2.5 mt-1">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                {isPremium ? 'VIP Активен' : 'VIP не активен'}
              </h2>
              {isPremium && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-[11px] font-black uppercase">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>30 дней</span>
                </span>
              )}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border ${
              isPremium
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/35'
                : 'bg-white/5 text-slate-400 border-white/10'
            }`}
          >
            <Crown className={`w-6 h-6 ${isPremium ? 'fill-amber-400/30' : ''}`} />
          </div>
        </div>

        {/* Status metrics grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-400 font-bold">
              <Radio className="w-3.5 h-3.5 text-purple-400" />
              <span>Текущий API</span>
            </div>
            <div className={`font-black text-sm ${isPremium ? 'text-amber-300' : 'text-slate-200'}`}>
              {isPremium ? 'VIP API (Без рекламы)' : 'Kodik API (Все озвучки)'}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-400 font-bold">
              <CalendarClock className="w-3.5 h-3.5 text-purple-400" />
              <span>Дата окончания VIP</span>
            </div>
            <div className="text-white font-bold text-sm">
              {formattedExpiry}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-400 font-bold">
              <Hourglass className="w-3.5 h-3.5 text-purple-400" />
              <span>Осталось дней</span>
            </div>
            <div className={`font-black text-sm ${isPremium ? 'text-emerald-400' : 'text-slate-300'}`}>
              {isPremium ? `${computedDays} дн.` : '0 дн.'}
            </div>
          </div>
        </div>

        {/* Promo Code Activation Form */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-600/20 text-purple-300 border border-purple-500/30">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-white font-black text-sm sm:text-base">
                Активация по промокоду
              </h3>
              <p className="text-xs text-slate-400">
                Каждый промокод действителен один раз и даёт 30 дней VIP.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitPromo} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value.toUpperCase());
                if (feedback) setFeedback(null);
              }}
              placeholder="MBVIP-XXXX-XXXX"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              disabled={submitting}
              className="flex-1 px-4 py-3.5 rounded-2xl bg-white/5 border border-white/15 text-white text-base sm:text-sm font-bold tracking-wider placeholder-slate-500 focus:outline-none focus:border-purple-500 uppercase"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/30 transition-all active:scale-98 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Проверка...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Активировать</span>
                </>
              )}
            </button>
          </form>

          {feedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {/* Comparison: Standard vs VIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-1.5 text-slate-300 font-bold mb-1">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Обычный пользователь</span>
            </div>
            <div className="text-slate-400 font-medium">
              Автоматически подключён только Kodik API (все озвучки Kodik).
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-purple-600/20 border border-purple-500/40">
            <div className="flex items-center gap-1.5 text-amber-300 font-black mb-1">
              <Crown className="w-3.5 h-3.5" />
              <span>VIP-пользователь (30 дней)</span>
            </div>
            <div className="text-white font-semibold">
              Kodik отключён • Автоматически подключаются VIP API без рекламы в 1080p.
            </div>
          </div>
        </div>

        {/* Perks List */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          {perks.map((perk, idx) => {
            const Icon = perk.icon;
            return (
              <div key={idx} className="flex items-start gap-3 text-xs sm:text-sm font-semibold text-slate-200">
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Icon className="w-3 h-3" />
                </div>
                <span>{perk.text}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Success Modal */}
      {isSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md p-6 rounded-3xl bg-[#161329] border border-purple-500/40 text-center shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-purple-600/20 text-purple-400 flex items-center justify-center mx-auto mb-4 border border-purple-500/30">
              <Crown className="w-8 h-8 fill-purple-400 text-purple-300" />
            </div>
            <h3 className="text-xl font-black text-white">VIP активирован на 30 дней!</h3>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Kodik API отключён для вашего аккаунта, и сервер автоматически переключил плеер на{' '}
              <strong className="text-amber-300">VIP API 1080p без рекламы</strong>.
            </p>
            <button
              onClick={() => setIsSuccessModal(false)}
              className="w-full mt-6 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs cursor-pointer shadow-lg shadow-purple-600/30"
            >
              Перейти к просмотру
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
