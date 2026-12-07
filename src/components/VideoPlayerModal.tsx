import React, { useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';
import {
  X,
  Tv,
  Radio,
  Layers,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  RefreshCw,
  Crown,
  Lock,
  Film,
  FastForward,
  AlertCircle,
} from 'lucide-react';
import { Anime, PlayerSource, AnimeEpisode, AnimeSeason } from '../types';

interface VideoPlayerModalProps {
  anime: Anime | null;
  isOpen: boolean;
  onClose: () => void;
  initialEpisode?: number;
  isPremium?: boolean;
  authToken?: string | null;
  onOpenPremium?: () => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  anime,
  isOpen,
  onClose,
  initialEpisode = 1,
  isPremium = false,
  authToken = null,
  onOpenPremium,
}) => {
  const [activeId, setActiveId] = useState<string>('');
  const [activeShikimoriId, setActiveShikimoriId] = useState<string>('');
  const [activeTitle, setActiveTitle] = useState<string>('');
  const [currentEpisode, setCurrentEpisode] = useState(initialEpisode);
  const [activeSourceId, setActiveSourceId] = useState<string>('kodik');
  const [selectedQuality, setSelectedQuality] = useState<'480p' | '720p' | '1080p'>(
    isPremium ? '1080p' : '720p'
  );
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [playerLoading, setPlayerLoading] = useState<boolean>(true);
  const [sources, setSources] = useState<PlayerSource[]>([]);
  const [episodesList, setEpisodesList] = useState<AnimeEpisode[]>([]);
  const [seasonsList, setSeasonsList] = useState<AnimeSeason[]>([]);
  const [seasonsLoading, setSeasonsLoading] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  // 1080p Premium prompt state for free users
  const [showQualityLockModal, setShowQualityLockModal] = useState<boolean>(false);

  // Native HLS video refs & opening skip state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resumeTimeRef = useRef<number>(0);
  const [showSkipOpening, setShowSkipOpening] = useState<boolean>(false);
  const [vipStreamError, setVipStreamError] = useState<boolean>(false);
  const [reloadSeq, setReloadSeq] = useState<number>(0);

  // Initialize active anime info when modal opens or prop changes
  useEffect(() => {
    if (!anime || !isOpen) return;
    const derivedShiki =
      anime.shikimoriId ||
      (anime.id.startsWith('shiki_') ? anime.id.replace('shiki_', '') : '');
    setActiveId(anime.id);
    setActiveShikimoriId(derivedShiki);
    setActiveTitle(anime.title);
    setCurrentEpisode(initialEpisode);
    setActiveSourceId(isPremium ? 'vip_hls' : 'kodik');
    setVipStreamError(false);
    resumeTimeRef.current = 0;
  }, [anime?.id, isOpen, initialEpisode, isPremium]);

  // Sync default quality when Premium status changes
  useEffect(() => {
    setSelectedQuality(isPremium ? '1080p' : '720p');
    if (isPremium) {
      setShowQualityLockModal(false);
    }
  }, [isPremium]);

  // Fetch all seasons / franchise parts for activeShikimoriId
  useEffect(() => {
    if (!isOpen || !activeShikimoriId) {
      setSeasonsList([]);
      return;
    }
    let cancelled = false;
    setSeasonsLoading(true);
    fetch(`/api/anime/${encodeURIComponent(activeShikimoriId)}/seasons`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data?.seasons)) {
          setSeasonsList(data.seasons);
        }
      })
      .catch(() => {
        if (!cancelled) setSeasonsList([]);
      })
      .finally(() => {
        if (!cancelled) setSeasonsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeShikimoriId, isOpen]);

  // Fetch resolved player data strictly from server (server decides VIP vs Kodik)
  useEffect(() => {
    if (!isOpen || !activeTitle) return;

    let cancelled = false;
    setPlayerLoading(true);
    setVipStreamError(false);

    const fetchPlayerData = async () => {
      try {
        const params = new URLSearchParams({
          id: activeId,
          title: activeTitle,
          episode: String(currentEpisode),
        });
        if (activeShikimoriId) params.set('shikimoriId', activeShikimoriId);

        const res = await fetch(`/api/player/resolve?${params.toString()}`, {
          credentials: 'include',
          cache: 'no-store',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data.sources && Array.isArray(data.sources)) {
            setSources(data.sources);
            setActiveSourceId(data.sources[0]?.id || (data.isPremium ? 'vip_hls' : 'kodik'));
          }
          if (data.episodes && Array.isArray(data.episodes)) {
            setEpisodesList(data.episodes);
          }
        }
      } catch (err) {
        console.error('Player resolution error:', err);
      } finally {
        if (!cancelled) setPlayerLoading(false);
      }
    };

    fetchPlayerData();
    return () => {
      cancelled = true;
    };
  }, [activeId, activeShikimoriId, activeTitle, isOpen, isPremium, authToken, reloadSeq]);

  const currentSource = sources.find((s) => s.id === activeSourceId) || sources[0];
  const currentEpData = episodesList.find((e) => e.number === currentEpisode);

  const activeHlsUrl =
    currentSource?.type === 'vip_hls'
      ? selectedQuality === '480p'
        ? currentEpData?.hls_480 || currentEpData?.hls_720 || (isPremium ? currentEpData?.hls_1080 : undefined)
        : selectedQuality === '1080p' && isPremium
        ? currentEpData?.hls_1080 || currentEpData?.hls_720 || currentEpData?.hls_480
        : currentEpData?.hls_720 || currentEpData?.hls_480 || (isPremium ? currentEpData?.hls_1080 : undefined)
      : undefined;

  // Bind Hls.js for AniLibria HLS (.m3u8) or direct native playback for ad-free AnimeVost MP4
  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    const video = videoRef.current;
    if (!isOpen || currentSource?.type !== 'vip_hls' || !activeHlsUrl || !video) {
      return;
    }

    const savedTime = resumeTimeRef.current;
    resumeTimeRef.current = 0;
    setVipStreamError(false);

    const isDirectMp4 = /\.mp4(\?|$)/i.test(activeHlsUrl);

    if (isDirectMp4) {
      video.src = activeHlsUrl;
      const onLoaded = () => {
        if (savedTime > 1) video.currentTime = savedTime;
        video.play().catch(() => {});
      };
      const onErr = () => {
        setVipStreamError(true);
      };
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onErr, { once: true });
      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onErr);
        video.removeAttribute('src');
        video.load();
      };
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        xhrSetup: (xhr) => {
          xhr.withCredentials = true;
          if (authToken) {
            xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
          }
        },
      });
      hlsRef.current = hls;
      hls.loadSource(activeHlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (savedTime > 1) {
          video.currentTime = savedTime;
        }
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, errData) => {
        if (errData.fatal) {
          hls.destroy();
          hlsRef.current = null;
          setVipStreamError(true);
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = activeHlsUrl;
      const onLoadedNative = () => {
        if (savedTime > 1) video.currentTime = savedTime;
        video.play().catch(() => {});
      };
      const onErrNative = () => {
        setVipStreamError(true);
      };
      video.addEventListener('loadedmetadata', onLoadedNative, { once: true });
      video.addEventListener('error', onErrNative, { once: true });
      return () => {
        video.removeEventListener('loadedmetadata', onLoadedNative);
        video.removeEventListener('error', onErrNative);
      };
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [isOpen, currentSource?.type, activeHlsUrl, currentEpisode, authToken]);

  if (!isOpen || !anime) return null;

  const totalEpisodes =
    episodesList.length > 0
      ? episodesList.length
      : anime.episodesCount || anime.currentEpisodes || 12;

  const handleEpisodeChange = (ep: number) => {
    resumeTimeRef.current = 0;
    setShowSkipOpening(false);
    setCurrentEpisode(ep);
    setPlayerLoading(true);
    setTimeout(() => setPlayerLoading(false), 250);
  };

  const handleSelectSeason = (season: AnimeSeason) => {
    if (season.shikimoriId === activeShikimoriId) return;
    setActiveId(season.id);
    setActiveShikimoriId(season.shikimoriId);
    setActiveTitle(season.title);
    setCurrentEpisode(1);
    setPlayerLoading(true);
    showToast(`Переключено на: ${season.seasonLabel} — ${season.title}`);
  };

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleGoToPremium = () => {
    setShowQualityLockModal(false);
    onClose();
    if (onOpenPremium) onOpenPremium();
  };

  const handleQualityClick = (q: '480p' | '720p' | '1080p') => {
    if (q === '1080p' && !isPremium) {
      setShowQualityLockModal(true);
      return;
    }
    if (videoRef.current && currentSource?.type === 'vip_hls') {
      resumeTimeRef.current = videoRef.current.currentTime || 0;
    }
    setSelectedQuality(q);
    showToast(`Выбрано качество ${q === '1080p' ? '1080p Full HD' : q === '720p' ? '720p HD' : '480p SD'}`);
  };

  const kodikEmbedUrl = currentSource?.type === 'kodik' ? currentSource.embedUrl : '';

  const finalEmbedUrl =
    !isPremium && currentSource?.type === 'kodik' && kodikEmbedUrl
      ? kodikEmbedUrl.includes('?')
        ? `${kodikEmbedUrl}&episode=${currentEpisode}`
        : `${kodikEmbedUrl}?episode=${currentEpisode}`
      : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/95 backdrop-blur-xl animate-fade-in overflow-y-auto">
      <div
        className={`relative w-full ${
          isTheaterMode ? 'max-w-7xl' : 'max-w-5xl'
        } bg-[#0e111a] border border-white/10 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col my-auto transition-all duration-300`}
      >
        {notification && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-purple-600/90 text-white text-xs font-bold shadow-2xl border border-white/20 backdrop-blur-md animate-fade-in max-w-[90%] text-center">
            {notification}
          </div>
        )}

        {/* Top Header Bar */}
        <div className="p-3 sm:p-4 bg-[#131724] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/20 flex-shrink-0">
              <Tv className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white text-[10px] font-black uppercase tracking-wider">
                  Серия {currentEpisode}
                </span>

                {isPremium ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-950 font-black bg-gradient-to-r from-amber-400 to-amber-500 px-2 py-0.5 rounded-md shadow-sm">
                    <Crown className="w-3 h-3 fill-slate-950" />
                    <span>VIP • 1080p • Без рекламы</span>
                  </span>
                ) : (
                  <button
                    onClick={() => setShowQualityLockModal(true)}
                    className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-bold bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/30 transition-colors cursor-pointer"
                    title="1080p доступно только с подпиской VIP"
                  >
                    <Lock className="w-3 h-3" />
                    <span>
                      {currentSource?.type === 'vip_hls' ? '720p HD • Без рекламы' : '720p HD'} • 1080p VIP
                    </span>
                  </button>
                )}

                {currentEpData?.title && (
                  <span className="hidden md:inline-block text-slate-400 text-xs truncate max-w-xs">
                    {currentEpData.title}
                  </span>
                )}
              </div>
              <h2 className="font-extrabold text-white text-sm sm:text-base line-clamp-1 mt-0.5">
                {activeTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              onClick={() => setIsTheaterMode(!isTheaterMode)}
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isTheaterMode
                  ? 'bg-purple-600 border-purple-500 text-white'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
              title="Режим кинотеатра"
            >
              <span>Широкий</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 border border-white/10 transition-all cursor-pointer"
              title="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Season / Franchise Switcher Bar (1 сезон, 2 сезон, 3 сезон...) */}
        {(seasonsList.length > 1 || seasonsLoading) && (
          <div className="px-3 sm:px-4 py-2 bg-[#101320] border-b border-white/5 flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-[11px] text-purple-300 font-black uppercase tracking-wider flex items-center gap-1 flex-shrink-0">
              <Film className="w-3.5 h-3.5 text-purple-400" />
              Сезоны:
            </span>
            {seasonsLoading && seasonsList.length === 0 ? (
              <span className="text-xs text-slate-500">Загрузка сезонов...</span>
            ) : (
              seasonsList.map((s) => {
                const isActive = s.shikimoriId === activeShikimoriId;
                return (
                  <button
                    key={s.shikimoriId}
                    onClick={() => handleSelectSeason(s)}
                    title={`${s.title}${s.year ? ` (${s.year})` : ''}`}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-purple-600/30 ring-1 ring-white/20'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/5'
                    }`}
                  >
                    {isActive && <CheckCircle2 className="w-3 h-3 text-emerald-300" />}
                    <span>{s.seasonLabel}</span>
                    {s.year && <span className="text-[10px] opacity-70">({s.year})</span>}
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* Server-Controlled Automatic API Status & Quality Bar (No Manual API Switcher) */}
        <div className="px-3 sm:px-4 py-2.5 bg-[#0b0e17] border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-slate-400 font-medium flex items-center gap-1 flex-shrink-0">
              <Radio className="w-3.5 h-3.5 text-purple-400" />
              Источник:
            </span>
            <span
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 truncate ${
                isPremium || currentSource?.type === 'vip_hls'
                  ? 'bg-gradient-to-r from-amber-500/20 to-purple-600/25 text-amber-300 border border-amber-500/35'
                  : 'bg-white/10 text-slate-200 border border-white/10'
              }`}
            >
              {isPremium || currentSource?.type === 'vip_hls' ? (
                <>
                  <Crown className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="truncate">{currentSource?.name || 'VIP API • Без рекламы (Авто)'}</span>
                </>
              ) : (
                <span className="truncate">{currentSource?.name || 'Kodik API (Все озвучки)'}</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 font-semibold mr-1 hidden sm:inline">
              Качество:
            </span>
            {(['480p', '720p', '1080p'] as const).map((q) => {
              const isLocked = q === '1080p' && !isPremium;
              const isActive = selectedQuality === q && !isLocked;
              return (
                <button
                  key={q}
                  onClick={() => handleQualityClick(q)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-purple-600 text-white shadow-sm'
                      : isLocked
                      ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isLocked && <Lock className="w-3 h-3" />}
                  <span>{q}</span>
                  {q === '1080p' && <Crown className="w-3 h-3 text-amber-400" />}
                </button>
              );
            })}

            <button
              onClick={() => {
                setVipStreamError(false);
                setReloadSeq((n) => n + 1);
              }}
              className="p-1.5 ml-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-xs flex items-center gap-1 transition-colors cursor-pointer"
              title="Обновить плеер"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Player Display Container */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden">
          {playerLoading && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 gap-3">
              <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                Подключение {currentSource?.name || (isPremium ? 'VIP API' : 'Kodik API')}...
              </p>
            </div>
          )}

          {/* 1080p Quality Lock Prompt Overlay */}
          {showQualityLockModal && (
            <div className="absolute inset-0 z-40 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mb-4">
                <Lock className="w-7 h-7" />
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white">
                Качество 1080p и VIP API доступны с подпиской VIP
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-md mt-2 mb-6">
                Без подписки автоматически подключён Kodik API (до 720p). Активируйте VIP-промокод на 30 дней на странице VIP, чтобы автоматически перейти на VIP API без рекламы.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={handleGoToPremium}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 hover:from-amber-400 hover:to-purple-500 text-white font-black text-xs shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>Активировать VIP</span>
                </button>
                <button
                  onClick={() => setShowQualityLockModal(false)}
                  className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  Смотреть в 720p
                </button>
              </div>
            </div>
          )}

          {isPremium || currentSource?.type === 'vip_hls' ? (
            activeHlsUrl && !vipStreamError ? (
              <div className="relative w-full h-full bg-black">
                <video
                  ref={videoRef}
                  controls
                  playsInline
                  autoPlay
                  className="w-full h-full object-contain bg-black"
                  onTimeUpdate={(e) => {
                    const t = e.currentTarget.currentTime;
                    const op = currentEpData?.opening;
                    if (op && t >= op.start && t < op.stop - 1) {
                      setShowSkipOpening(true);
                    } else {
                      setShowSkipOpening(false);
                    }
                  }}
                />
                {showSkipOpening && currentEpData?.opening && (
                  <button
                    onClick={() => {
                      if (videoRef.current && currentEpData?.opening) {
                        videoRef.current.currentTime = currentEpData.opening.stop;
                        setShowSkipOpening(false);
                      }
                    }}
                    className="absolute bottom-16 right-4 z-30 px-4 py-2 rounded-xl bg-purple-600/90 hover:bg-purple-500 text-white text-xs font-black shadow-xl border border-white/20 backdrop-blur-md flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>Пропустить опенинг</span>
                  </button>
                )}
              </div>
            ) : !playerLoading ? (
              <div className="flex flex-col items-center justify-center p-6 text-center max-w-md gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-sm sm:text-base font-black text-white">
                  Серия временно недоступна в VIP API
                </h3>
                <p className="text-xs text-slate-400">
                  Для VIP-подписчиков автоматически используются только VIP API (Kodik отключён). Попробуйте обновить поток или выбрать другую серию.
                </p>
                <button
                  onClick={() => {
                    setVipStreamError(false);
                    setReloadSeq((n) => n + 1);
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Повторить загрузку</span>
                </button>
              </div>
            ) : null
          ) : finalEmbedUrl ? (
            <iframe
              key={`player-${activeShikimoriId}-${activeSourceId}-${currentEpisode}-${finalEmbedUrl}`}
              src={finalEmbedUrl}
              title={`${activeTitle} - Серия ${currentEpisode}`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : null}
        </div>

        {/* Source Description banner */}
        <div className="px-4 py-2 bg-[#0d101b] border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
          <span className="truncate">
            {currentSource?.description ||
              (isPremium
                ? 'VIP API: прямой поток без рекламы (выбирается автоматически)'
                : 'Kodik API: все сезоны, серии и студии озвучки (выбирается автоматически)')}
          </span>
          <span className="flex-shrink-0 text-emerald-400 font-medium ml-2">
            {isPremium || currentSource?.type === 'vip_hls'
              ? '● VIP API • Без рекламы'
              : '● Kodik API • Все озвучки'}
          </span>
        </div>

        {/* Controls & Episode Nav Toolbar */}
        <div className="p-3 sm:p-4 bg-[#131724] border-t border-white/5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => currentEpisode > 1 && handleEpisodeChange(currentEpisode - 1)}
              disabled={currentEpisode <= 1}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                currentEpisode <= 1
                  ? 'bg-white/5 text-slate-600 cursor-not-allowed'
                  : 'bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Предыдущая</span>
            </button>

            <button
              onClick={() => currentEpisode < totalEpisodes && handleEpisodeChange(currentEpisode + 1)}
              disabled={currentEpisode >= totalEpisodes}
              className={`flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentEpisode >= totalEpisodes
                  ? 'bg-white/5 text-slate-600 cursor-not-allowed'
                  : 'bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/20'
              }`}
            >
              <span>Следующая</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-slate-400 font-medium">
            {isPremium || currentSource?.type === 'vip_hls'
              ? 'Прямой VIP-поток без рекламы (выбран сервером автоматически)'
              : 'Озвучка выбирается внутри плеера Kodik API'}
          </div>
        </div>

        {/* Episode Quick Selector Bar (1..N) */}
        <div className="p-3 sm:p-4 bg-[#0a0c14] border-t border-white/5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              Список серий (Всего: {totalEpisodes})
            </span>
            <span className="text-slate-400 text-[11px]">
              Выбрана: <strong className="text-purple-400">Серия {currentEpisode}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {Array.from({ length: Math.min(totalEpisodes, 120) }, (_, i) => i + 1).map((ep) => {
              const epInfo = episodesList.find((e) => e.number === ep);
              return (
                <button
                  key={ep}
                  onClick={() => handleEpisodeChange(ep)}
                  title={epInfo?.title || `Серия ${ep}`}
                  className={`flex-shrink-0 min-w-10 h-10 px-2 rounded-xl font-black text-xs transition-all flex items-center justify-center cursor-pointer ${
                    currentEpisode === ep
                      ? 'bg-gradient-to-tr from-purple-600 to-pink-500 text-white shadow-lg shadow-purple-600/40 ring-2 ring-purple-400 scale-105'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {ep}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
