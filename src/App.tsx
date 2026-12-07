import React, { useState, useEffect, useMemo } from 'react';
import {
  Flame,
  Compass,
  Calendar,
  Layers,
  Sparkles,
  Bookmark,
  Search,
  Star,
  Play,
  Film,
  Bot,
  ChevronRight,
  TrendingUp,
  Clock,
  Trash2,
  Share2,
  X,
  SlidersHorizontal,
  Crown,
  HelpCircle,
  ExternalLink,
  MessageSquare,
  Send,
  Trophy,
  Users,
  Palette,
  GitBranch,
  Shuffle,
  Eye,
  CheckCircle2,
  Info,
  Tv,
  ShieldAlert,
  Heart,
  ThumbsUp,
  MessageCircle,
  Loader2,
} from 'lucide-react';
import { Anime, ScheduleItem, UserProfile, ViewTab } from './types';
import { Header } from './components/Header';
import { AnimeOnDrawer } from './components/AnimeOnDrawer';
import { AnimeCarousel } from './components/AnimeCarousel';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AiSenseiModal } from './components/AiSenseiModal';
import { AiRecommenderModal } from './components/AiRecommenderModal';
import { AnimeDetailsModal } from './components/AnimeDetailsModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { SearchModal } from './components/SearchModal';
import { AuthModal } from './components/AuthModal';
import { PremiumView } from './components/PremiumView';

// Local storage keys
const BOOKMARKS_KEY = 'mb_universe_bookmarks';
const USER_KEY = 'mb_universe_user';
const PREMIUM_KEY = 'mb_universe_premium';

export default function App() {
  const [currentTab, setCurrentTab] = useState<ViewTab>('home');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [apiKeyConnected, setApiKeyConnected] = useState<boolean>(true);

  // Data states
  const [animeList, setAnimeList] = useState<Anime[]>([]);
  const [homeFeed, setHomeFeed] = useState<{
    featured: Anime[];
    row1: Anime[];
    row2: Anime[];
    row3: Anime[];
  } | null>(null);
  const [loadingHomeFeed, setLoadingHomeFeed] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroClips, setHeroClips] = useState<{ mediaUrl: string; mediaType: 'video' | 'gif'; durationMs?: number }[]>([]);
  const [heroClipIdx, setHeroClipIdx] = useState(0);
  const [heroMediaFailed, setHeroMediaFailed] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // User, subscription, and bookmark states
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<Anime[]>([]);
  const [apiStatuses, setApiStatuses] = useState<
    { name: string; ok: boolean; status: number; latencyMs: number }[]
  >([]);
  const [checkingApis, setCheckingApis] = useState(false);

  // Modals
  const [selectedAnime, setSelectedAnime] = useState<Anime | null>(null);
  const [playingAnime, setPlayingAnime] = useState<Anime | null>(null);
  const [aiSenseiOpen, setAiSenseiOpen] = useState(false);
  const [aiRecommenderOpen, setAiRecommenderOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Catalog category & filter controls (15,000+ database)
  const [catalogCategory, setCatalogCategory] = useState<'all' | 'ongoing' | 'season' | 'popular'>('all');
  const [showCatalogFilters, setShowCatalogFilters] = useState(false);

  // Catalog filters & pagination
  const [filters, setFilters] = useState({
    searchQuery: '',
    status: 'Все',
    genre: 'Все',
    sortBy: 'rating' as 'rating' | 'popularity' | 'year',
  });
  const [catalogAnimes, setCatalogAnimes] = useState<Anime[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogTotal, setCatalogTotal] = useState(15000);
  const [catalogHasMore, setCatalogHasMore] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogLoadingMore, setCatalogLoadingMore] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Check API status
  useEffect(() => {
    fetch('/api/status')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.apiKeyConfigured !== undefined) {
          setApiKeyConnected(Boolean(data.apiKeyConfigured));
        }
      })
      .catch((e) => console.warn('Status check failed:', e));
  }, []);

  const refreshApisStatus = async () => {
    setCheckingApis(true);
    try {
      const r = await fetch('/api/apis/status');
      const data = await r.json();
      if (Array.isArray(data?.apis)) {
        setApiStatuses(data.apis);
      }
    } catch (e) {
      console.warn('APIs health check error:', e);
    } finally {
      setCheckingApis(false);
    }
  };

  useEffect(() => {
    if (currentTab === 'admin') {
      refreshApisStatus();
    }
  }, [currentTab]);

  const fetchHomeFeed = async (showSpinner = false) => {
    if (showSpinner) setLoadingHomeFeed(true);
    try {
      const r = await fetch(`/api/anime/home-feed?t=${Date.now()}`);
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data?.row1) && Array.isArray(data?.row2) && Array.isArray(data?.row3)) {
          setHomeFeed({
            featured: Array.isArray(data.featured) ? data.featured : [],
            row1: data.row1,
            row2: data.row2,
            row3: data.row3,
          });
          setHeroIndex(0);
        }
      }
    } catch (err) {
      console.error('Home feed fetch error:', err);
    } finally {
      if (showSpinner) setLoadingHomeFeed(false);
    }
  };

  // Fetch initial home feed, catalog & schedule
  useEffect(() => {
    setLoadingCatalog(true);
    fetchHomeFeed(false);

    fetch('/api/anime/catalog?page=1&limit=30')
      .then((r) => r.json())
      .then((data) => {
        if (data?.animes && Array.isArray(data.animes)) {
          setAnimeList(data.animes);
          setCatalogAnimes(data.animes);
          if (typeof data.total === 'number') setCatalogTotal(data.total);
          if (typeof data.hasMore === 'boolean') setCatalogHasMore(data.hasMore);
        }
      })
      .catch((err) => console.error('Failed to load anime catalog:', err))
      .finally(() => setLoadingCatalog(false));

    fetch('/api/anime-schedule')
      .then((r) => r.json())
      .then((data) => {
        if (data?.schedule) {
          setSchedule(data.schedule);
        }
      })
      .catch((err) => console.error('Schedule fetch error:', err));
  }, []);

  // Server-backed Catalog query across 15,000+ anime whenever filters/category change
  useEffect(() => {
    if (currentTab !== 'catalog') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCatalogLoading(true);
      try {
        const params = new URLSearchParams({
          page: '1',
          limit: '30',
          status: filters.status,
          genre: filters.genre,
          sortBy: filters.sortBy,
          category: catalogCategory,
        });
        if (filters.searchQuery.trim()) {
          params.set('search', filters.searchQuery.trim());
        }
        const res = await fetch(`/api/anime/catalog?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (Array.isArray(data?.animes)) {
            setCatalogAnimes(data.animes);
            setCatalogPage(1);
            setCatalogHasMore(Boolean(data.hasMore));
            if (typeof data.total === 'number') setCatalogTotal(data.total);
          }
        }
      } catch (err) {
        console.error('Catalog filter query error:', err);
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }, filters.searchQuery ? 350 : 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentTab, filters.searchQuery, filters.status, filters.genre, filters.sortBy, catalogCategory]);

  const handleLoadMoreCatalog = async () => {
    if (catalogLoadingMore || !catalogHasMore) return;
    const nextPage = catalogPage + 1;
    setCatalogLoadingMore(true);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: '30',
        status: filters.status,
        genre: filters.genre,
        sortBy: filters.sortBy,
        category: catalogCategory,
      });
      if (filters.searchQuery.trim()) {
        params.set('search', filters.searchQuery.trim());
      }
      const res = await fetch(`/api/anime/catalog?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.animes)) {
          setCatalogAnimes((prev) => {
            const existing = new Set(prev.map((x) => x.shikimoriId || x.id));
            const uniqueNext = data.animes.filter(
              (x: Anime) => !existing.has(x.shikimoriId || x.id)
            );
            return [...prev, ...uniqueNext];
          });
          setCatalogPage(nextPage);
          setCatalogHasMore(Boolean(data.hasMore) && data.animes.length > 0);
        }
      }
    } catch (err) {
      console.error('Load more catalog error:', err);
    } finally {
      setCatalogLoadingMore(false);
    }
  };

  // Load user, OAuth/Email server session, and bookmarks (purge any legacy global VIP key)
  useEffect(() => {
    try {
      localStorage.removeItem(PREMIUM_KEY);

      const savedBookmarks = localStorage.getItem(BOOKMARKS_KEY);
      if (savedBookmarks) setBookmarks(JSON.parse(savedBookmarks));
    } catch (e) {
      console.error(e);
    }

    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
        } else {
          setCurrentUser(null);
          localStorage.removeItem(USER_KEY);
        }
      })
      .catch(() => {
        // fallback only if offline
        try {
          const savedUser = localStorage.getItem(USER_KEY);
          if (savedUser) setCurrentUser(JSON.parse(savedUser));
        } catch {
          // ignore
        }
      });
  }, []);

  // Refresh server-validated VIP status when opening VIP tab
  useEffect(() => {
    if (currentTab !== 'premium') return;
    fetch('/api/auth/me', {
      credentials: 'include',
      cache: 'no-store',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && 'user' in data) {
          if (data.user) {
            setCurrentUser(data.user);
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          } else {
            setCurrentUser(null);
            localStorage.removeItem(USER_KEY);
          }
        }
      })
      .catch(() => {});
  }, [currentTab, authToken]);

  // VIP belongs strictly to the active signed-in account
  const isPremium = Boolean(currentUser?.isPremium);

  const handleRedeemPromo = async (code: string): Promise<{ ok: boolean; message?: string }> => {
    if (!currentUser) {
      setAuthOpen(true);
      const msg = 'Сначала войдите в аккаунт для активации VIP-промокода.';
      showToast(msg);
      return { ok: false, message: msg };
    }

    try {
      const res = await fetch('/api/vip/redeem', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MB-UNIVERSE',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ code }),
      });

      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setCurrentUser(null);
        setAuthToken(null);
        localStorage.removeItem(USER_KEY);
        setAuthOpen(true);
        const msg = 'Сессия истекла — войдите в аккаунт заново для активации промокода.';
        showToast(msg);
        return { ok: false, message: msg };
      }

      if (!res.ok || !data?.user) {
        const errMsg = data?.error || 'Не удалось активировать промокод.';
        showToast(errMsg);
        return { ok: false, message: errMsg };
      }

      setCurrentUser(data.user);
      if (data.token) setAuthToken(data.token);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      const successMsg = data.message || `VIP активирован на 30 дней для ${data.user.name}!`;
      showToast(successMsg);
      return { ok: true, message: successMsg };
    } catch {
      const errMsg = 'Ошибка сети при проверке промокода.';
      showToast(errMsg);
      return { ok: false, message: errMsg };
    }
  };

  const toggleBookmark = (anime: Anime) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.id === anime.id);
      const updated = exists ? prev.filter((b) => b.id !== anime.id) : [anime, ...prev];
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const isBookmarked = (id: string) => bookmarks.some((b) => b.id === id);

  const handleSelectRandomAnime = () => {
    if (animeList.length > 0) {
      const randomIndex = Math.floor(Math.random() * animeList.length);
      const randomItem = animeList[randomIndex];
      setPlayingAnime(randomItem);
    }
  };

  const handleSelectAnimeByName = async (title: string) => {
    const allKnown = [...animeList, ...catalogAnimes];
    const found = allKnown.find(
      (a) =>
        a.title.toLowerCase().includes(title.toLowerCase()) ||
        a.titleRomaji?.toLowerCase().includes(title.toLowerCase())
    );
    if (found) {
      setSelectedAnime(found);
      return;
    }
    try {
      const res = await fetch(`/api/anime/external-search?q=${encodeURIComponent(title)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.animes) && data.animes.length > 0) {
          setSelectedAnime(data.animes[0]);
          return;
        }
      }
    } catch {
      // ignore fallback to catalog search
    }
    setFilters((prev) => ({ ...prev, searchQuery: title }));
    setCurrentTab('catalog');
  };

  // Strictly non-overlapping 3 rows + featured slides for Home screen
  const homeRows = useMemo(() => {
    if (
      homeFeed &&
      homeFeed.row1.length > 0 &&
      homeFeed.row2.length > 0 &&
      homeFeed.row3.length > 0
    ) {
      return homeFeed;
    }

    const used = new Set<string>();
    const takeUnique = (source: Anime[], limit: number) => {
      const out: Anime[] = [];
      for (const item of source) {
        const key = String(item.shikimoriId || item.id);
        if (used.has(key)) continue;
        used.add(key);
        out.push(item);
        if (out.length >= limit) break;
      }
      return out;
    };

    const shuffled = [...animeList];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const featured = takeUnique(shuffled, Math.min(5, Math.max(1, Math.floor(shuffled.length / 4))));
    const ongoingCandidates = shuffled.filter((a) => a.isOngoing || a.status === 'Онгоинг');
    const row1 = takeUnique([...ongoingCandidates, ...shuffled], 10);
    const remainingCount = Math.max(1, shuffled.length - used.size);
    const row2 = takeUnique(shuffled, Math.min(10, Math.ceil(remainingCount / 2)));
    const row3 = takeUnique(shuffled, 10);

    return { featured, row1, row2, row3 };
  }, [homeFeed, animeList]);

  const featuredSlides = homeRows.featured;
  const featuredAnime =
    featuredSlides.length > 0
      ? featuredSlides[heroIndex % featuredSlides.length]
      : animeList[0] || null;

  useEffect(() => {
    if (!featuredAnime) {
      setHeroClips([]);
      setHeroClipIdx(0);
      return;
    }
    let cancelled = false;
    setHeroMediaFailed(false);
    setHeroClipIdx(0);

    const params = new URLSearchParams({
      title: featuredAnime.title || '',
      romaji: featuredAnime.titleRomaji || '',
      shikimoriId: featuredAnime.shikimoriId || '',
    });

    fetch(`/api/anime/hero-gif?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data?.items) && data.items.length > 0) {
          setHeroClips(data.items);
        } else if (data?.mediaUrl && data?.mediaType) {
          setHeroClips([{ mediaUrl: data.mediaUrl, mediaType: data.mediaType, durationMs: data.durationMs || 5500 }]);
        } else {
          setHeroClips([]);
        }
      })
      .catch(() => {
        if (!cancelled) setHeroClips([]);
      });

    return () => {
      cancelled = true;
    };
  }, [featuredAnime?.id, featuredAnime?.title, featuredAnime?.titleRomaji, featuredAnime?.shikimoriId]);

  const activeHeroClip =
    heroClips.length > 0 ? heroClips[heroClipIdx % heroClips.length] : null;
  const nextHeroClip =
    heroClips.length > 1 ? heroClips[(heroClipIdx + 1) % heroClips.length] : null;

  // Preload next GIF when using GIF fallback and advance smoothly after duration
  useEffect(() => {
    if (heroClips.length <= 1 || heroMediaFailed || activeHeroClip?.mediaType !== 'gif') return;
    if (nextHeroClip?.mediaUrl && nextHeroClip.mediaType === 'gif') {
      const preloadImg = new Image();
      preloadImg.src = nextHeroClip.mediaUrl;
    }
    const waitMs = Math.min(9500, Math.max(4500, activeHeroClip?.durationMs || 5500));
    const timer = window.setTimeout(() => {
      setHeroClipIdx((i) => (i + 1) % heroClips.length);
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [heroClips, heroClipIdx, heroMediaFailed, activeHeroClip, nextHeroClip]);

  // Catalog display list (backed by 15,000+ Shikimori + AniList server API, with instant local fallback)
  const filteredCatalog = useMemo(() => {
    return catalogAnimes.length > 0 ? catalogAnimes : animeList;
  }, [catalogAnimes, animeList]);

  return (
    <div
      className={`min-h-screen transition-colors duration-200 pb-20 lg:pb-8 ${
        theme === 'dark' ? 'bg-[#0c0d14] text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl bg-purple-600 text-white font-bold text-xs shadow-2xl border border-white/20 backdrop-blur-md animate-fade-in flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>{toastMessage}</span>
        </div>
      )}
      {/* Top Global Header with MB UNIVERSE brand */}
      <Header
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onToggleDrawer={() => setDrawerOpen(true)}
        onOpenAiSensei={() => setAiSenseiOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        currentUser={currentUser}
        isPremium={isPremium}
        bookmarksCount={bookmarks.length}
        apiKeyConnected={apiKeyConnected}
      />

      {/* Slide-out Drawer Menu matching IMG_7550 */}
      <AnimeOnDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenAuth={() => setAuthOpen(true)}
        currentUser={currentUser}
        isPremium={isPremium}
        onSelectRandomAnime={handleSelectRandomAnime}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      {/* VIEW: HOME TAB (Direct reproduction of user screenshot IMG_7548) */}
      {currentTab === 'home' && (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-2">
          {/* Hero Banner with Unobstructed Live Anime GIF Screen + Info Panel Below */}
          {featuredAnime && (
            <section className="rounded-3xl overflow-hidden bg-[#110e1e] border border-white/10 shadow-2xl my-3 group">
              {/* Top Pure Trailer / Live Scene Screen (Autoplay, Non-Interactive, Unobstructed) */}
              <div className="relative w-full h-[230px] sm:h-[360px] lg:h-[430px] overflow-hidden bg-[#0a0814] select-none">
                <img
                  src={featuredAnime.backdrop || featuredAnime.poster || '/api/img'}
                  alt={featuredAnime.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (target.dataset.fb === '2') return;
                    if (!target.dataset.fb && featuredAnime.poster && target.src !== featuredAnime.poster) {
                      target.dataset.fb = '1';
                      target.src = featuredAnime.poster;
                    } else {
                      target.dataset.fb = '2';
                      target.src = '/api/img';
                    }
                  }}
                  className="w-full h-full object-cover object-center sm:object-top pointer-events-none"
                />
                {activeHeroClip && !heroMediaFailed && (
                  activeHeroClip.mediaType === 'video' ? (
                    <video
                      key={activeHeroClip.mediaUrl}
                      src={activeHeroClip.mediaUrl}
                      autoPlay
                      loop={heroClips.length === 1}
                      muted
                      playsInline
                      preload="auto"
                      disablePictureInPicture
                      controlsList="nodownload nofullscreen noremoteplayback"
                      onCanPlay={(e) => {
                        e.currentTarget.muted = true;
                        e.currentTarget.play().catch(() => {});
                      }}
                      onEnded={() => {
                        if (heroClips.length > 1) {
                          setHeroClipIdx((i) => (i + 1) % heroClips.length);
                        }
                      }}
                      onError={() => {
                        if (heroClips.length > 1 && heroClipIdx + 1 < heroClips.length) {
                          setHeroClipIdx((i) => i + 1);
                        } else {
                          setHeroMediaFailed(true);
                        }
                      }}
                      className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                    />
                  ) : (
                    <img
                      key={activeHeroClip.mediaUrl}
                      src={activeHeroClip.mediaUrl}
                      alt={`${featuredAnime.title} — момент`}
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (heroClips.length > 1 && heroClipIdx + 1 < heroClips.length) {
                          setHeroClipIdx((i) => i + 1);
                        } else {
                          setHeroMediaFailed(true);
                        }
                      }}
                      className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                    />
                  )
                )}
                {nextHeroClip && nextHeroClip.mediaType === 'video' && !heroMediaFailed && (
                  <video
                    key={`preload-${nextHeroClip.mediaUrl}`}
                    src={nextHeroClip.mediaUrl}
                    preload="auto"
                    muted
                    playsInline
                    className="hidden"
                    aria-hidden="true"
                  />
                )}

                {/* Transparent interaction shield so banner video cannot be paused, scrubbed, or clicked */}
                <div className="absolute inset-0 z-10" aria-hidden="true" />

                {/* Subtle bottom edge transition into info panel */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-14 bg-gradient-to-t from-[#110e1e] to-transparent" />
              </div>

              {/* Clean Info & Controls Panel Below the GIF */}
              <div className="p-5 sm:p-7 bg-[#110e1e]">
                {/* Badges line */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {/* Rating ★ 8.9 */}
                  <div className="flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black shadow-sm">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{featuredAnime.rating.toFixed(1)}</span>
                  </div>

                  {/* ТВ Сериал */}
                  <div className="px-3.5 py-1 rounded-xl bg-[#e11d48] text-white text-xs font-black shadow-md shadow-red-600/30">
                    {featuredAnime.type || 'ТВ Сериал'}
                  </div>

                  {/* Year */}
                  <div className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs font-bold">
                    {featuredAnime.year}
                  </div>

                  {/* Episodes */}
                  <div className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs font-bold">
                    {featuredAnime.currentEpisodes || 3} / {featuredAnime.episodesCount || 12} эп.
                  </div>

                  {/* Quality status */}
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-xs font-black">
                    <Tv className="w-3.5 h-3.5" />
                    <span>{isPremium ? 'VIP 1080p • Без рекламы' : 'HD 720p • 1080p VIP'}</span>
                  </div>
                </div>

                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h1 className="text-xl sm:text-3xl font-black text-white tracking-tight mb-1.5">
                      {featuredAnime.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-3xl line-clamp-2 font-medium">
                      {featuredAnime.description}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-row items-center gap-3 w-full lg:w-auto lg:min-w-[320px]">
                    <button
                      onClick={() => setPlayingAnime(featuredAnime)}
                      className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-purple-600/40 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Смотреть</span>
                    </button>

                    <button
                      onClick={() => setSelectedAnime(featuredAnime)}
                      className="flex-1 py-3.5 px-6 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-slate-300" />
                      <span>Подробнее</span>
                    </button>
                  </div>
                </div>

                {/* Carousel Pagination Indicator Dots */}
                {featuredSlides.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5 mt-5">
                    {featuredSlides.map((slide, idx) => {
                      const active = idx === heroIndex % featuredSlides.length;
                      return (
                        <button
                          key={slide.id}
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Слайд ${idx + 1}: ${slide.title}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            active
                              ? 'w-6 bg-purple-500 shadow-sm shadow-purple-500/50'
                              : 'w-1.5 bg-white/25 hover:bg-white/50'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Row 1: Онгоинги и новинки */}
          <AnimeCarousel
            title="Онгоинги и новинки"
            icon={
              <div className="w-6 h-6 rounded-full bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                <Play className="w-3 h-3 fill-purple-400 text-purple-400 ml-0.5" />
              </div>
            }
            extraAction={
              <button
                onClick={() => fetchHomeFeed(true)}
                disabled={loadingHomeFeed}
                className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/30 text-purple-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                title="Обновить все 3 ряда случайными аниме"
              >
                <Shuffle className={`w-3.5 h-3.5 ${loadingHomeFeed ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Перемешать</span>
              </button>
            }
            animes={homeRows.row1}
            onSelectAnime={setSelectedAnime}
            onPlayAnime={(a) => setPlayingAnime(a)}
            onToggleBookmark={toggleBookmark}
            isBookmarked={isBookmarked}
          />

          {/* Row 2: Случайная подборка из базы 15 000+ */}
          <AnimeCarousel
            title="Случайная подборка"
            icon={
              <div className="w-6 h-6 rounded-full bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center">
                <Shuffle className="w-3 h-3 text-indigo-400" />
              </div>
            }
            animes={homeRows.row2}
            onSelectAnime={setSelectedAnime}
            onPlayAnime={(a) => setPlayingAnime(a)}
            onToggleBookmark={toggleBookmark}
            isBookmarked={isBookmarked}
          />

          {/* Row 3: Популярное и хиты */}
          <AnimeCarousel
            title="Популярное и хиты"
            icon={
              <div className="w-6 h-6 rounded-full bg-rose-600/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
                <Heart className="w-3 h-3 fill-rose-400 text-rose-400" />
              </div>
            }
            animes={homeRows.row3}
            onSelectAnime={setSelectedAnime}
            onPlayAnime={(a) => setPlayingAnime(a)}
            onToggleBookmark={toggleBookmark}
            isBookmarked={isBookmarked}
          />

          {/* Section 4: Telegram Banner (@MBZOOM) */}
          <div className="my-6 p-5 sm:p-7 rounded-3xl bg-gradient-to-r from-sky-600/30 via-blue-600/20 to-indigo-950/40 border border-sky-500/30 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center sm:text-left">
              <div className="w-12 h-12 rounded-2xl bg-sky-500 text-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-sky-500/30">
                <Send className="w-6 h-6 ml-0.5" />
              </div>
              <div>
                <h3 className="text-white font-black text-base sm:text-lg">
                  Подписывайся на наш Telegram @MBZOOM
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  Узнавай первыми о выходе новых серий, анонсах и промокодах MB UNIVERSE
                </p>
              </div>
            </div>

            <a
              href="https://t.me/MBZOOM"
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg shadow-sky-500/30 transition-all hover:scale-105 active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span>@MBZOOM</span>
            </a>
          </div>

          {/* Footer Section */}
          <footer className="mt-12 pt-8 pb-12 border-t border-white/5 text-center text-xs text-slate-500">
            <div className="flex flex-wrap items-center justify-center gap-3 mb-4 font-medium">
              <button
                onClick={() => setCurrentTab('updates')}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Оферта
              </button>
              <span>•</span>
              <button
                onClick={() => setCurrentTab('updates')}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Политика
              </button>
              <span>•</span>
              <button
                onClick={() => setCurrentTab('updates')}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Соглашение
              </button>
              <span>•</span>
              <button
                onClick={() => setCurrentTab('updates')}
                className="hover:text-slate-300 transition-colors cursor-pointer"
              >
                Правообладателям
              </button>
            </div>

            <p className="text-slate-400 font-semibold mb-3">© 2026 MB UNIVERSE</p>

            <a
              href="https://t.me/MBZOOM"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-purple-300 font-bold transition-colors"
            >
              @MBZOOM
            </a>
          </footer>
        </main>
      )}

      {/* VIEW: CATALOG TAB (Matches Screenshot IMG_7549) */}
      {currentTab === 'catalog' && (
        <main className="max-w-7xl mx-auto px-3 sm:px-6 py-5">
          {/* Header & Subtitle */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Каталог аниме</h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                База из {catalogTotal.toLocaleString('ru-RU')}+ тайтлов (Shikimori + AniList) в плеере Kodik с выбором озвучки и сезонов
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-300 text-xs font-black">
              {catalogTotal.toLocaleString('ru-RU')}+ аниме
            </span>
          </div>

          {/* Categories Horizontal Pills (Matches Screenshot IMG_7549) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-4">
            {[
              { id: 'all', label: 'Все аниме', icon: null },
              { id: 'ongoing', label: 'Онгоинги', icon: Flame },
              { id: 'season', label: 'Топ сезона', icon: Star },
              { id: 'popular', label: 'Популярное', icon: Crown },
            ].map((cat) => {
              const active = catalogCategory === cat.id;
              const Icon = cat.icon;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCatalogCategory(cat.id as any)}
                  className={`flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30 ring-1 ring-white/20'
                      : 'bg-[#151324] text-slate-300 hover:text-white hover:bg-white/10 border border-white/5'
                  }`}
                >
                  {Icon && <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-300' : 'text-slate-400'}`} />}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search & Filter Trigger Bar (Matches Screenshot IMG_7549) */}
          <div className="flex items-center gap-2 mb-6">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                placeholder="Поиск по названиям..."
                className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#151324] border border-white/10 text-white text-xs placeholder-slate-500 outline-none focus:border-purple-500 transition-colors"
              />
              {filters.searchQuery && (
                <button
                  onClick={() => setFilters({ ...filters, searchQuery: '' })}
                  className="absolute right-3.5 top-3 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              onClick={() => setShowCatalogFilters(!showCatalogFilters)}
              className={`flex items-center gap-1.5 px-4 py-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                showCatalogFilters
                  ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-600/30'
                  : 'bg-[#151324] text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-300" />
              <span className="hidden sm:inline">Фильтры</span>
            </button>
          </div>

          {/* Expandable Filter Box */}
          {showCatalogFilters && (
            <div className="p-4 rounded-2xl bg-[#121020] border border-white/10 mb-6 flex flex-wrap gap-3 animate-fade-in shadow-xl">
              <select
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="px-3.5 py-2 rounded-xl bg-[#1c1830] border border-white/10 text-xs text-slate-200 outline-none cursor-pointer"
              >
                <option value="Все">Все статусы</option>
                <option value="Онгоинг">Онгоинг</option>
                <option value="Вышел">Вышел</option>
              </select>

              <select
                value={filters.genre}
                onChange={(e) => setFilters({ ...filters, genre: e.target.value })}
                className="px-3.5 py-2 rounded-xl bg-[#1c1830] border border-white/10 text-xs text-slate-200 outline-none cursor-pointer"
              >
                <option value="Все">Все жанры</option>
                {[
                  'Экшен',
                  'Фэнтези',
                  'Драма',
                  'Комедия',
                  'Приключения',
                  'Сверхъестественное',
                  'Сёнен',
                  'Романтика',
                  'Фантастика',
                  'Повседневность',
                  'Военное',
                  'Психологическое',
                  'Триллер',
                ].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters({ ...filters, sortBy: e.target.value as 'rating' | 'popularity' | 'year' })
                }
                className="px-3.5 py-2 rounded-xl bg-[#1c1830] border border-white/10 text-xs text-slate-200 outline-none cursor-pointer"
              >
                <option value="rating">По рейтингу</option>
                <option value="popularity">По популярности</option>
                <option value="year">По году выхода</option>
              </select>

              {(filters.status !== 'Все' || filters.genre !== 'Все' || filters.searchQuery) && (
                <button
                  onClick={() =>
                    setFilters({ searchQuery: '', status: 'Все', genre: 'Все', sortBy: 'rating' })
                  }
                  className="px-3.5 py-2 rounded-xl bg-red-600/20 text-red-300 border border-red-500/30 text-xs font-bold hover:bg-red-600 hover:text-white transition-colors cursor-pointer ml-auto"
                >
                  Сбросить фильтры
                </button>
              )}
            </div>
          )}

          {/* Catalog Grid matching Screenshot IMG_7549 */}
          {catalogLoading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-purple-400 mb-3" />
              <p className="text-xs font-semibold">Загрузка каталога из базы 15 000+ аниме...</p>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="text-center py-20 text-slate-400 bg-[#121020] rounded-3xl border border-white/5 p-8">
              <p className="text-base font-bold text-white mb-2">Ничего не найдено</p>
              <p className="text-xs text-slate-400 mb-5">
                Попробуйте изменить параметры фильтрации или поисковый запрос.
              </p>
              <button
                onClick={() => {
                  setFilters({ searchQuery: '', status: 'Все', genre: 'Все', sortBy: 'rating' });
                  setCatalogCategory('all');
                }}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                {filteredCatalog.map((anime) => {
                  const bookmarked = isBookmarked(anime.id);
                  return (
                    <div
                      key={anime.id}
                      onClick={() => setPlayingAnime(anime)}
                      className="group bg-[#141224] rounded-2xl overflow-hidden border border-white/5 hover:border-red-500/40 cursor-pointer transition-all hover:-translate-y-1 shadow-lg flex flex-col justify-between"
                    >
                      <div className="relative aspect-[3/4.2] overflow-hidden bg-[#18152c]">
                        <img
                          src={anime.poster || '/api/img'}
                          alt={anime.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget as HTMLImageElement;
                            if (target.dataset.fb === '2') return;
                            if (!target.dataset.fb && anime.backdrop && target.src !== anime.backdrop) {
                              target.dataset.fb = '1';
                              target.src = anime.backdrop;
                            } else {
                              target.dataset.fb = '2';
                              target.src = '/api/img';
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                        {/* Rating badge */}
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-xs text-amber-300 text-[10px] font-black flex items-center gap-1 shadow">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span>{anime.rating.toFixed(1)}</span>
                        </div>

                        {/* Top-Right Quick Buttons: Info + Bookmark */}
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAnime(anime);
                            }}
                            className="w-7 h-7 rounded-lg bg-black/55 text-white/85 hover:bg-purple-600 hover:text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer"
                            title="Сезоны и описание"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleBookmark(anime);
                            }}
                            className={`w-7 h-7 rounded-lg backdrop-blur-md flex items-center justify-center transition-all cursor-pointer ${
                              bookmarked
                                ? 'bg-red-600 text-white shadow-md'
                                : 'bg-black/55 text-white/85 hover:bg-red-600 hover:text-white'
                            }`}
                            title={bookmarked ? 'В закладках' : 'Добавить в закладки'}
                          >
                            <Bookmark className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>

                        {/* TV Serial badge */}
                        <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-[#e11d48] text-white text-[10px] font-bold shadow-sm">
                          {anime.type || 'ТВ Сериал'}
                        </div>
                      </div>

                      <div className="p-3">
                        <h3 className="font-bold text-xs text-white group-hover:text-red-300 transition-colors line-clamp-1">
                          {anime.title}
                        </h3>
                        <div className="text-[11px] text-slate-400 mt-1 font-medium line-clamp-1">
                          {anime.year} • {anime.studio || 'MB UNIVERSE'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {catalogHasMore && (
                <div className="mt-8 flex justify-center">
                  <button
                    onClick={handleLoadMoreCatalog}
                    disabled={catalogLoadingMore}
                    className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs shadow-xl shadow-purple-600/30 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {catalogLoadingMore ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Загрузка следующей страницы...</span>
                      </>
                    ) : (
                      <span>Загрузить ещё (загружено {filteredCatalog.length} из {catalogTotal.toLocaleString('ru-RU')}+)</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      )}

      {/* VIEW: SCHEDULE TAB */}
      {currentTab === 'schedule' && (
        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-black text-white">Расписание выхода серий</h2>
            <p className="text-xs text-slate-400 mt-1">
              Следите за расписанием новых эпизодов с русской озвучкой
            </p>
          </div>

          <div className="space-y-3">
            {schedule.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  if (item.animeId) {
                    const found = animeList.find((a) => a.id === item.animeId);
                    if (found) setPlayingAnime(found);
                  }
                }}
                className="flex items-center gap-4 p-4 rounded-2xl bg-[#111420] border border-white/5 hover:border-red-500/30 cursor-pointer transition-all group"
              >
                <img
                  src={item.poster || '/api/img'}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (target.dataset.fb === '2') return;
                    if (!target.dataset.fb && item.animeId) {
                      const found = animeList.find((a) => a.id === item.animeId);
                      if (found?.backdrop && target.src !== found.backdrop) {
                        target.dataset.fb = '1';
                        target.src = found.backdrop;
                        return;
                      }
                    }
                    target.dataset.fb = '2';
                    target.src = '/api/img';
                  }}
                  className="w-16 h-20 object-cover rounded-xl shadow group-hover:scale-105 transition-transform bg-[#151926]"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs text-purple-400 font-extrabold">
                      {item.dayName || 'Эфир'} • {item.time}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">
                      {item.status}
                    </span>
                  </div>
                  <h4 className="font-extrabold text-sm sm:text-base text-white group-hover:text-purple-300 transition-colors">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1">Эпизод № {item.episodeNumber}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="p-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs flex items-center gap-1 shadow-md shadow-purple-600/30">
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span className="hidden sm:inline">Смотреть</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* VIEW: COLLECTIONS TAB */}
      {currentTab === 'collections' && (
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-black text-white">Тематические подборки</h2>
            <p className="text-xs text-slate-400 mt-1">Курируемые списки лучших аниме MB UNIVERSE</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                title: 'Шедевры темного фэнтези',
                desc: 'Мрачные миры, бескомпромиссные герои и глубокая драма.',
                anime: animeList[0],
                count: '12 тайтлов',
              },
              {
                title: 'Лучшие сёнэны с непревзойденной анимацией',
                desc: 'Динамичные сражения, дружба и эпические битвы.',
                anime: animeList[1],
                count: '15 тайтлов',
              },
              {
                title: 'Душевные и атмосферные истории',
                desc: 'Глубокие произведения о путешествиях, чувствах и вечности.',
                anime: animeList[6] || animeList[2],
                count: '10 тайтлов',
              },
            ].map((col, idx) => (
              <div
                key={idx}
                onClick={() => col.anime && setPlayingAnime(col.anime)}
                className="group relative rounded-3xl overflow-hidden bg-[#111420] border border-white/5 hover:border-purple-500/40 cursor-pointer shadow-xl"
              >
                <div className="relative h-48 overflow-hidden">
                  {col.anime && (
                    <img
                      src={col.anime.backdrop || col.anime.poster || '/api/img'}
                      alt={col.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget as HTMLImageElement;
                        if (target.dataset.fb === '2') return;
                        if (!target.dataset.fb && col.anime?.poster && target.src !== col.anime.poster) {
                          target.dataset.fb = '1';
                          target.src = col.anime.poster;
                        } else {
                          target.dataset.fb = '2';
                          target.src = '/api/img';
                        }
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 brightness-60"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111420] to-transparent" />
                  <span className="absolute top-3 right-3 text-[11px] font-bold px-2.5 py-1 rounded-full bg-black/60 text-purple-300 backdrop-blur-xs">
                    {col.count}
                  </span>
                </div>
                <div className="p-5">
                  <h3 className="text-base font-extrabold text-white group-hover:text-purple-300 transition-colors">
                    {col.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-2 line-clamp-2">{col.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* VIEW: LEADERBOARD TAB */}
      {currentTab === 'leaderboard' && (
        <main className="max-w-4xl mx-auto px-4 py-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-white">Лидерборд MB UNIVERSE</h2>
              <p className="text-xs text-slate-400">Топ тайтлов по оценкам зрителей и просмотрам</p>
            </div>
          </div>

          <div className="space-y-3">
            {animeList.map((anime, index) => (
              <div
                key={anime.id}
                onClick={() => setPlayingAnime(anime)}
                className="flex items-center gap-4 p-4 rounded-2xl bg-[#111420] border border-white/5 hover:border-purple-500/30 cursor-pointer transition-all group"
              >
                <div
                  className={`w-8 h-8 rounded-xl font-black text-sm flex items-center justify-center ${
                    index === 0
                      ? 'bg-amber-500 text-black'
                      : index === 1
                      ? 'bg-slate-300 text-black'
                      : index === 2
                      ? 'bg-amber-700 text-white'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {index + 1}
                </div>
                <img
                  src={anime.poster || '/api/img'}
                  alt={anime.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (!target.dataset.fb) {
                      target.dataset.fb = '1';
                      target.src = '/api/img';
                    }
                  }}
                  className="w-14 h-18 object-cover rounded-xl bg-[#151926]"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-extrabold text-sm sm:text-base text-white group-hover:text-purple-300 transition-colors line-clamp-1">
                    {anime.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {anime.year} • {anime.type} • {anime.studio}
                  </p>
                </div>
                <div className="text-right">
                  <div className="flex items-center justify-end gap-1 text-amber-400 font-black text-sm">
                    <Star className="w-4 h-4 fill-amber-400" />
                    <span>{anime.rating}</span>
                  </div>
                  {anime.viewsCount && (
                    <span className="text-[11px] text-slate-500">{anime.viewsCount} просм.</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* VIEW: COMMUNITY / TOGETHER / COSMETICS / UPDATES / PREMIUM */}
      {currentTab === 'together' && (
        <main className="max-w-3xl mx-auto px-4 py-12 text-center">
          <div className="w-16 h-16 rounded-3xl bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-white">Совместный просмотр MB UNIVERSE</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto mt-2">
            Смотрите аниме синхронно вместе с друзьями, общайтесь в реальном времени и делитесь эмоциями.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => handleSelectRandomAnime()}
              className="px-6 py-3 rounded-2xl bg-purple-600 text-white font-extrabold text-xs shadow-lg shadow-purple-600/30 cursor-pointer"
            >
              Создать комнату просмотра
            </button>
          </div>
        </main>
      )}

      {currentTab === 'cosmetics' && (
        <main className="max-w-3xl mx-auto px-4 py-12 text-center">
          <div className="w-16 h-16 rounded-3xl bg-pink-600/20 border border-pink-500/30 text-pink-400 flex items-center justify-center mx-auto mb-4">
            <Palette className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-white">Косметика и Кастомизация</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto mt-2">
            Выбирайте уникальные рамки аватарок, неоновые темы оформления и эксклюзивные бейджи для своего профиля.
          </p>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {['Неоновый Сакура', 'Киберпанк Токио', 'Магический Фиолет', 'Темный Титан'].map(
              (name, i) => (
                <div
                  key={i}
                  className="p-4 rounded-2xl bg-[#111420] border border-white/10 text-center hover:border-purple-500 cursor-pointer transition-colors"
                >
                  <div className="w-12 h-12 rounded-full mx-auto bg-gradient-to-tr from-purple-500 to-pink-500 mb-2" />
                  <span className="text-xs font-bold text-white">{name}</span>
                </div>
              )
            )}
          </div>
        </main>
      )}

      {currentTab === 'updates' && (
        <main className="max-w-3xl mx-auto px-4 py-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <GitBranch className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-white">Обновления MB UNIVERSE (v3.0)</h2>
              <p className="text-xs text-slate-400">История изменений и новые возможности</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#111420] border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="font-extrabold text-sm text-purple-300">
                  Версия 3.0: База 15 000+ аниме, сезоны в плеере и Kodik API
                </span>
                <span className="text-[11px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md">
                  Актуальная
                </span>
              </div>
              <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
                <li>Подключён плеер Kodik API (Все озвучки) + резерв Kinobox</li>
                <li>Переключатель сезонов (1, 2, 3 сезон и фильмы) прямо внутри плеера и карточки тайтла</li>
                <li>Подключена база 15 000+ аниме через Shikimori GraphQL и AniList API с проксированием постеров</li>
                <li>VIP SYSTEM 2.0: подписка на 30 дней по одноразовым промокодам и серверное автопереключение между Kodik API и VIP API без рекламы</li>
                <li>Интеграция Gemini 4 для AI Сенсея и умных рекомендаций</li>
              </ul>
            </div>
          </div>
        </main>
      )}

      {currentTab === 'ai-finder' && (
        <main className="max-w-3xl mx-auto px-4 py-12 text-center space-y-6">
          <div className="w-16 h-16 rounded-3xl bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-3xl font-black text-white">AI Сенсей и Подборщик MB UNIVERSE</h2>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            Спроси у нейро-ассистента хронологию, разбор сюжета без спойлеров или подбери аниме по настроению.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setAiSenseiOpen(true)}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black text-xs shadow-lg shadow-purple-600/30 flex items-center gap-2 cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>Чат с AI Сенсеем</span>
            </button>
            <button
              onClick={() => setAiRecommenderOpen(true)}
              className="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-black text-xs flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Умный AI-подборщик</span>
            </button>
          </div>
        </main>
      )}

      {currentTab === 'premium' && (
        <main className="max-w-4xl mx-auto px-3 sm:px-6 pb-10">
          <PremiumView
            currentUser={currentUser}
            isPremium={isPremium}
            expiresAt={currentUser?.premiumExpiresAt}
            remainingDays={currentUser?.remainingDays}
            onRedeemPromo={handleRedeemPromo}
            onRequireAuth={() => setAuthOpen(true)}
          />
        </main>
      )}

      {/* VIEW: BOOKMARKS TAB */}
      {currentTab === 'history' && (
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">Мои закладки</h2>
              <p className="text-xs text-slate-400 mt-1">
                Сохранено тайтлов: <span className="text-purple-400 font-bold">{bookmarks.length}</span>
              </p>
            </div>
            {bookmarks.length > 0 && (
              <button
                onClick={() => {
                  setBookmarks([]);
                  localStorage.removeItem(BOOKMARKS_KEY);
                }}
                className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Очистить все
              </button>
            )}
          </div>

          {bookmarks.length === 0 ? (
            <div className="text-center py-20 text-slate-400">
              <Bookmark className="w-10 h-10 mx-auto mb-3 text-slate-600" />
              <p className="text-base font-bold mb-1">Список закладок пуст</p>
              <p className="text-xs text-slate-500 mb-4">
                Нажимайте кнопку [+] на любом аниме, чтобы добавить его в свой список!
              </p>
              <button
                onClick={() => setCurrentTab('home')}
                className="px-5 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs cursor-pointer"
              >
                Вернуться на главную
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {bookmarks.map((anime) => (
                <div
                  key={anime.id}
                  onClick={() => setPlayingAnime(anime)}
                  className="group bg-[#111420] rounded-2xl overflow-hidden border border-white/5 hover:border-purple-500/40 cursor-pointer transition-all hover:-translate-y-1 shadow-lg relative"
                >
                  <div className="relative aspect-[3/4.2] overflow-hidden">
                    <img
                      src={anime.poster || '/api/img'}
                      alt={anime.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget as HTMLImageElement;
                        if (!target.dataset.fb) {
                          target.dataset.fb = '1';
                          target.src = '/api/img';
                        }
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 bg-[#151926]"
                    />
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/60 text-amber-300 text-[10px] font-black">
                      ★ {anime.rating}
                    </div>
                  </div>
                  <div className="p-3">
                    <h4 className="font-bold text-xs text-white group-hover:text-purple-300 transition-colors line-clamp-1">
                      {anime.title}
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {anime.year} • {anime.type}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      )}

      {/* VIEW: DISCUSSIONS TAB (Community Feed) */}
      {currentTab === 'discussions' && (
        <main className="max-w-4xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-600/20 text-red-400 border border-red-500/30 flex items-center justify-center">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white">Обсуждения MB UNIVERSE</h2>
                <p className="text-xs text-slate-400">Обсуждайте горячие онгоинги, делитесь теориями и отзывами</p>
              </div>
            </div>
            <button
              onClick={() => showToast('Функция создания темы активна для зарегистрированных зрителей')}
              className="px-4 py-2.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-600/25 flex items-center gap-1.5 cursor-pointer"
            >
              <span>+ Новая тема</span>
            </button>
          </div>

          <div className="space-y-4">
            {[
              {
                id: 1,
                author: 'Kagami_Kun',
                avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
                title: 'Необъятный океан 3: вернется ли старый состав клуба?',
                content: 'В свежем промо-ролике 3-го сезона показали новые локации на Окинаве! Кто как думает, переплюнет ли новый сезон комедийную планку первого?',
                anime: 'Необъятный океан 3',
                likes: 142,
                comments: 38,
                time: '15 минут назад',
                tag: 'Теории и спойлеры',
              },
              {
                id: 2,
                author: 'SenpaiReviewer',
                avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
                title: 'Сравнение озвучек Студийная Банда vs SHIZA Project для Магической битвы',
                content: 'Сравнил перевод ключевых реплик Годжо и Сукуны. Голоса подобраны отлично в обеих версиях, но в дубляже эмоциональный накал просто на высоте.',
                anime: 'Магическая битва',
                likes: 289,
                comments: 74,
                time: '2 часа назад',
                tag: 'Озвучка',
              },
              {
                id: 3,
                author: 'Sakura_Mochi',
                avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
                title: 'Финал Атаки Титанов: ваши ощущения спустя время',
                content: 'Пересмотрела в плеере MB UNIVERSE в 1080p без рекламы. Смысл выбора Эрена раскрывается совершенно иначе при повторном взгляде.',
                anime: 'Атака титанов',
                likes: 512,
                comments: 120,
                time: 'Вчера',
                tag: 'Обсуждение финала',
              },
            ].map((post) => (
              <div
                key={post.id}
                className="p-5 rounded-2xl bg-[#141224] border border-white/5 hover:border-red-500/30 transition-all shadow-md"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={post.avatar}
                      alt={post.author}
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-red-500/40"
                    />
                    <div>
                      <span className="font-bold text-xs text-white">{post.author}</span>
                      <span className="text-[10px] text-slate-500 ml-2">• {post.time}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-600/10 text-red-400 border border-red-500/20">
                    {post.tag}
                  </span>
                </div>

                <h3 className="font-extrabold text-sm sm:text-base text-white mb-2">{post.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed mb-4">{post.content}</p>

                <div className="flex items-center justify-between pt-3 border-t border-white/5 text-xs text-slate-400">
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => showToast('Вы поставили отметку «Мне нравится»')}
                      className="flex items-center gap-1.5 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span>{post.likes}</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{post.comments} ответов</span>
                    </div>
                  </div>
                  <span className="text-[11px] text-red-300 font-semibold">{post.anime}</span>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* VIEW: ADMIN TAB (Admin Panel & API Monitor) */}
      {currentTab === 'admin' && (
        <main className="max-w-4xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white">Панель управления MB UNIVERSE</h2>
                <p className="text-xs text-slate-400">Мониторинг Kodik, Shikimori 15 000+, AniList, Kinobox и AI Gemini</p>
              </div>
            </div>
            <button
              onClick={refreshApisStatus}
              disabled={checkingApis}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {checkingApis ? 'Проверка...' : 'Проверить все API'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            <div className="p-4 rounded-2xl bg-[#141224] border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-slate-400 font-bold">Gemini 4 AI</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    apiKeyConnected
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {apiKeyConnected ? 'Активен' : 'Нужен ключ'}
                </span>
              </div>
              <p className="text-lg font-black text-white">AI Сенсей</p>
              <p className="text-[11px] text-slate-500 mt-1">Чат, подбор, анализ</p>
            </div>

            {(apiStatuses.length > 0
              ? apiStatuses
              : [
                  { name: 'Kodik API (Все озвучки)', ok: true, status: 200, latencyMs: 55 },
                  { name: 'Shikimori API (15 000+)', ok: true, status: 200, latencyMs: 90 },
                  { name: 'AniList GraphQL API', ok: true, status: 200, latencyMs: 110 },
                  { name: 'Kinobox API (Резерв)', ok: true, status: 200, latencyMs: 140 },
                ]
            ).map((api) => (
              <div key={api.name} className="p-4 rounded-2xl bg-[#141224] border border-white/10">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-slate-400 font-bold truncate">{api.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      api.ok
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {api.ok ? 'Онлайн' : 'Резерв'}
                  </span>
                </div>
                <p className="text-lg font-black text-white">{api.latencyMs} мс</p>
                <p className="text-[11px] text-slate-500 mt-1">HTTP {api.status || 'fallback'}</p>
              </div>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-[#141224] border border-white/10 space-y-4">
            <h3 className="font-extrabold text-sm text-white">Управление и диагностика MB UNIVERSE</h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={refreshApisStatus}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-all cursor-pointer"
              >
                Пинг всех API
              </button>
              <button
                onClick={() =>
                  showToast(
                    `Подключена база ${catalogTotal.toLocaleString('ru-RU')}+ аниме (Shikimori + AniList + Kodik)`
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-all cursor-pointer"
              >
                Проверить базу ({catalogTotal.toLocaleString('ru-RU')}+)
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Floating Chat / AI Sensei Button */}
      <button
        onClick={() => setAiSenseiOpen(true)}
        className="fixed bottom-22 lg:bottom-6 right-4 sm:right-6 z-30 w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-tr from-red-600 via-rose-600 to-amber-500 text-white shadow-2xl shadow-red-600/50 hover:scale-110 active:scale-95 transition-transform flex items-center justify-center cursor-pointer ring-2 ring-white/20"
        title="AI Сенсей MB UNIVERSE"
        aria-label="Чат с AI Сенсеем"
      >
        <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onOpenChat={() => setAiSenseiOpen(true)}
        currentUser={currentUser}
        isPremium={isPremium}
      />

      {/* MODALS */}
      <VideoPlayerModal
        anime={playingAnime}
        isOpen={Boolean(playingAnime)}
        onClose={() => setPlayingAnime(null)}
        isPremium={isPremium}
        authToken={authToken}
        onOpenPremium={() => setCurrentTab('premium')}
      />

      <AnimeDetailsModal
        anime={selectedAnime}
        onClose={() => setSelectedAnime(null)}
        isBookmarked={selectedAnime ? isBookmarked(selectedAnime.id) : false}
        onToggleBookmark={toggleBookmark}
        onOpenPlayer={(a) => setPlayingAnime(a)}
        onOpenAiSensei={(a) => {
          setSelectedAnime(a);
          setAiSenseiOpen(true);
        }}
      />

      <AiSenseiModal
        isOpen={aiSenseiOpen}
        onClose={() => setAiSenseiOpen(false)}
        currentAnime={selectedAnime || playingAnime}
        onSelectAnimeByName={handleSelectAnimeByName}
      />

      <AiRecommenderModal
        isOpen={aiRecommenderOpen}
        onClose={() => setAiRecommenderOpen(false)}
        onSelectTitle={handleSelectAnimeByName}
      />

      <SearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectAnime={(a) => setPlayingAnime(a)}
        localDataset={animeList}
        onAskAi={(prompt) => {
          setAiSenseiOpen(true);
        }}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        currentUser={currentUser}
        isPremium={isPremium}
        onSuccess={(u, token) => {
          setCurrentUser(u);
          setAuthToken(token || null);
          showToast(
            u.isPremium
              ? `Добро пожаловать, ${u.name}! VIP активен на этом аккаунте.`
              : `Добро пожаловать, ${u.name}!`
          );
        }}
        onLogout={() => {
          setCurrentUser(null);
          setAuthToken(null);
          localStorage.removeItem(USER_KEY);
          localStorage.removeItem(PREMIUM_KEY);
          fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'X-Requested-With': 'MB-UNIVERSE',
              ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
            },
          }).catch(() => {});
          showToast('Вы вышли из аккаунта.');
        }}
        onOpenPremium={() => setCurrentTab('premium')}
      />
    </div>
  );
}
