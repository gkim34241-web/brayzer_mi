export type FilterCategory = 'ads' | 'trackers' | 'popups' | 'miners' | 'cookies';
export type ProtectionLevel = 'basic' | 'strict' | 'max';
export type AccentTheme = 'cyan' | 'magenta' | 'amber' | 'matrix' | 'crimson' | 'violet';
export type ReaderTheme = 'cyber' | 'original';
export type SearchEngineId =
  | 'duckduckgo'
  | 'wikipedia'
  | 'wiktionary'
  | 'stackoverflow'
  | 'github'
  | 'yandex'
  | 'google';

export interface BlockedEntry {
  id: string;
  target: string;
  category: FilterCategory;
  reason: string;
  savedKb: number;
}

export interface ReaderBlock {
  type: 'heading' | 'paragraph' | 'quote' | 'list';
  text: string;
  items?: string[];
}

export interface ReaderContent {
  title: string;
  byline: string;
  readingMinutes: number;
  blocks: ReaderBlock[];
}

export interface LoadedPage {
  title: string;
  description: string;
  favicon: string;
  finalUrl: string;
  html: string;
  blocked: BlockedEntry[];
  savedKb: number;
  savedMs: number;
  isHttps: boolean;
  reader: ReaderContent;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

export interface SearchState {
  query: string;
  engine: SearchEngineId;
  results: SearchResult[];
  blockedAds: number;
  directUrl?: string;
  error?: string;
}

export interface BrowserTab {
  id: string;
  url: string;
  title: string;
  favicon: string;
  incognito: boolean;
  history: string[];
  historyIndex: number;
  loading: boolean;
  error: string | null;
  pageData: LoadedPage | null;
  searchData: SearchState | null;
  blocked: BlockedEntry[];
  savedKb: number;
  savedMs: number;
  readerMode: boolean;
  hibernated: boolean;
  lastActiveAt: number;
  directFrameUrl?: string | null;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  category: string;
  accent: string;
}

export interface HistoryItem {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface AdBlockSettings {
  enabled: boolean;
  level: ProtectionLevel;
  categories: Record<FilterCategory, boolean>;
  disabledHosts: string[];
  customRules: string[];
  readerTheme: ReaderTheme;
  blockImages: boolean;
}

export interface PerformanceSettings {
  liteMode: boolean;
  autoSleepTabs: boolean;
  maxActiveTabs: number;
  gamerMode: boolean;
  showFps: boolean;
  searchEngine: SearchEngineId;
  apiBaseUrl: string;
}

export interface TotalShieldStats {
  ads: number;
  trackers: number;
  popups: number;
  miners: number;
  cookies: number;
  savedKb: number;
  savedMs: number;
}
