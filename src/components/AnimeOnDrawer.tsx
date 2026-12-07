import React from 'react';
import {
  X,
  Home,
  Tv,
  Layers,
  Newspaper,
  Calendar,
  Dices,
  Scan,
  Trophy,
  Users,
  Palette,
  GitBranch,
  Crown,
  Gift,
  Send,
  LogIn,
  Sun,
  Moon,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ViewTab, UserProfile } from '../types';
import { AnimeOnLogo } from './AnimeOnLogo';

interface AnimeOnDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  onOpenAuth: () => void;
  currentUser: UserProfile | null;
  isPremium?: boolean;
  onSelectRandomAnime?: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const AnimeOnDrawer: React.FC<AnimeOnDrawerProps> = ({
  isOpen,
  onClose,
  currentTab,
  onSelectTab,
  onOpenAuth,
  currentUser,
  isPremium = false,
  onSelectRandomAnime,
  theme = 'dark',
  onToggleTheme,
}) => {
  const hasVip = Boolean(isPremium || currentUser?.isPremium);
  const handleTabClick = (tab: ViewTab) => {
    onSelectTab(tab);
    onClose();
  };

  const handleRandomClick = () => {
    if (onSelectRandomAnime) {
      onSelectRandomAnime();
    } else {
      onSelectTab('catalog');
    }
    onClose();
  };

  const sectionsList = [
    { id: 'home' as ViewTab, label: 'Главная', icon: Home },
    { id: 'catalog' as ViewTab, label: 'Каталог', icon: Tv },
    { id: 'collections' as ViewTab, label: 'Подборки', icon: Layers },
    { id: 'news' as ViewTab, label: 'Новости', icon: Newspaper },
    { id: 'schedule' as ViewTab, label: 'Расписание', icon: Calendar },
    { id: 'random' as ViewTab, label: 'Случайное аниме', icon: Dices, isCustom: true, onClick: handleRandomClick },
    { id: 'catalog' as ViewTab, label: 'Поиск по кадру', icon: Scan, isCustom: true, onClick: () => handleTabClick('catalog') },
    { id: 'leaderboard' as ViewTab, label: 'Лидерборд', icon: Trophy },
  ];

  const communityList = [
    { id: 'together' as ViewTab, label: 'Вместе', icon: Users },
    { id: 'cosmetics' as ViewTab, label: 'Косметика', icon: Palette },
    { id: 'updates' as ViewTab, label: 'Обновления', icon: GitBranch },
  ];

  const premiumList = [
    { id: 'premium' as ViewTab, label: 'MB Premium (1080p)', icon: Crown, isPremium: true },
    { id: 'premium' as ViewTab, label: 'Подарить подписку', icon: Gift, isGift: true },
    {
      id: 'telegram' as ViewTab,
      label: 'Telegram @MBZOOM',
      icon: Send,
      isExternal: true,
      onClick: () => window.open('https://t.me/MBZOOM', '_blank'),
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Dimmed backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            onClick={onClose}
          />

          {/* Drawer panel sliding in from right */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 300 }}
            className="relative w-80 max-w-[85vw] bg-[#0d0b17] text-slate-100 border-l border-white/10 h-full flex flex-col z-10 shadow-2xl overflow-y-auto no-scrollbar"
          >
            {/* Header: MB UNIVERSE Logo + Close button */}
            <div className="p-4 sm:p-5 flex items-center justify-between border-b border-white/5 sticky top-0 bg-[#0d0b17]/95 backdrop-blur-md z-20">
              <AnimeOnLogo size="sm" />

              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-6">
              {/* Big "Войти в аккаунт" / User Profile button */}
              <button
                onClick={() => {
                  onOpenAuth();
                  onClose();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-sm shadow-xl shadow-purple-600/30 flex items-center justify-between transition-transform active:scale-98 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <LogIn className="w-5 h-5 flex-shrink-0" />
                  <span className="truncate">{currentUser ? currentUser.name : 'Войти в аккаунт'}</span>
                  {hasVip && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider flex-shrink-0 shadow-sm">
                      <Crown className="w-3 h-3 fill-slate-950" />
                      VIP
                    </span>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-purple-200 flex-shrink-0" />
              </button>

              {/* Theme toggle row */}
              {onToggleTheme && (
                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/5 border border-white/5">
                  <span className="text-xs font-semibold text-slate-300">Тема оформления</span>
                  <button
                    onClick={onToggleTheme}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-600/20 text-purple-300 text-xs font-bold hover:bg-purple-600/30 transition-colors cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                        <span>Темная</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 text-indigo-300" />
                        <span>Светлая</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* SECTION: РАЗДЕЛЫ */}
              <div>
                <h4 className="text-[11px] font-black tracking-wider text-slate-400 uppercase mb-2 px-1">
                  Разделы
                </h4>
                <div className="space-y-1">
                  {sectionsList.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id && !item.isCustom;
                    return (
                      <button
                        key={idx}
                        onClick={item.onClick || (() => handleTabClick(item.id))}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 font-bold'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION: СООБЩЕСТВО */}
              <div>
                <h4 className="text-[11px] font-black tracking-wider text-slate-400 uppercase mb-2 px-1">
                  Сообщество
                </h4>
                <div className="space-y-1">
                  {communityList.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;
                    return (
                      <button
                        key={idx}
                        onClick={() => handleTabClick(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 font-bold'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION: PREMIUM */}
              <div>
                <h4 className="text-[11px] font-black tracking-wider text-amber-400/90 uppercase mb-2 px-1 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>Premium</span>
                </h4>
                <div className="space-y-1">
                  {premiumList.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id && !item.isGift && !item.isExternal;
                    return (
                      <button
                        key={idx}
                        onClick={item.onClick || (() => handleTabClick(item.id))}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black shadow-md shadow-amber-500/30'
                            : item.isPremium
                            ? 'text-amber-300 hover:text-amber-200 hover:bg-amber-500/10'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 ${
                            isActive
                              ? 'text-slate-950'
                              : item.isPremium
                              ? 'text-amber-400'
                              : 'text-slate-400'
                          }`}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer legal links and copyright */}
              <div className="pt-4 border-t border-white/5 text-[11px] text-slate-500 space-y-2">
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  <span className="hover:text-slate-300 cursor-pointer">Оферта</span>
                  <span className="hover:text-slate-300 cursor-pointer">Политика</span>
                  <span className="hover:text-slate-300 cursor-pointer">Соглашение</span>
                </div>
                <div className="flex items-center justify-between text-slate-500">
                  <span className="hover:text-slate-300 cursor-pointer">Правообладателям</span>
                  <span>© 2026 MB UNIVERSE</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
