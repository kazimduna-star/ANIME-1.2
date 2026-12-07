export interface PlayerSource {
  id: string;
  name: string;
  type: 'kodik' | 'kinobox' | 'vip_hls' | 'iframe';
  embedUrl: string;
  translation?: string;
  quality?: string;
  isDefault?: boolean;
  description?: string;
}

export interface AnimeSeason {
  id: string;
  shikimoriId: string;
  title: string;
  year?: number | null;
  kind?: string;
  poster?: string;
  seasonLabel: string;
}

export interface AnimeEpisode {
  number: number;
  title: string;
  duration?: string;
  airedDate?: string;
  thumbnail?: string;
  hls_1080?: string;
  hls_720?: string;
  hls_480?: string;
  opening?: { start: number; stop: number };
  ending?: { start: number; stop: number };
}

export interface Anime {
  id: string;
  title: string;
  titleRomaji?: string;
  poster: string;
  backdrop?: string;
  rating: number;
  viewsCount?: string;
  year: number;
  status: string;
  type: string;
  genres: string[];
  description?: string;
  studio?: string;
  episodesCount?: number;
  currentEpisodes?: number;
  season?: number;
  shikimoriId?: string;
  kinopoiskId?: string;
  youtubeTrailerId?: string;
  kodikEmbed?: string;
  anilibriaCode?: string;
  anilibriaId?: number;
  playerSources?: PlayerSource[];
  isOngoing?: boolean;
  popularity?: number;
  isTop100?: boolean;
  isPopularAllTime?: boolean;
  isPopularNew?: boolean;
}

export interface AiRecommendation {
  title: string;
  titleRomaji?: string;
  year: number;
  rating: number;
  genres: string[];
  whyWatch: string;
  matchReason: string;
  episodesCount?: number;
}

export interface AiAnalysis {
  spoilerFreePitch: string;
  keyStrengths: string[];
  targetAudience: string;
  pacingNote: string;
  verdict: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface ScheduleItem {
  id: string;
  dayOfWeek: number;
  dayName?: string;
  time: string;
  title: string;
  episodeNumber: number;
  animeId?: string;
  poster: string;
  status: string;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar: string;
  provider?: 'google' | 'apple' | 'email';
  accountKey?: string;
  isPremium?: boolean;
  premiumPlan?: '30days' | '1month' | '6month';
  premiumExpiresAt?: string;
  remainingDays?: number;
  activeApi?: 'vip' | 'kodik';
  level: number;
}

export type ViewTab =
  | 'home'
  | 'catalog'
  | 'schedule'
  | 'ai-finder'
  | 'collections'
  | 'discussions'
  | 'news'
  | 'history'
  | 'random'
  | 'leaderboard'
  | 'together'
  | 'cosmetics'
  | 'updates'
  | 'premium'
  | 'admin';

