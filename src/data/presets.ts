import type {
  AccentTheme,
  AdBlockSettings,
  BlockedEntry,
  BookmarkItem,
  FilterCategory,
  TotalShieldStats,
} from '../types';

export const NEWTAB_URL = 'voltnet://newtab';
export const ADTEST_URL = 'voltnet://adtest';
export const SEARCH_PREFIX = 'voltnet://search?q=';

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-adtest',
    title: 'Тест щита',
    url: ADTEST_URL,
    category: 'Демо',
    accent: '#00f0ff',
  },
  {
    id: 'bm-wiki',
    title: 'Википедия',
    url: 'https://ru.wikipedia.org/wiki/Киберпанк',
    category: 'Знания',
    accent: '#a78bfa',
  },
  {
    id: 'bm-habr',
    title: 'Хабр',
    url: 'https://habr.com/ru/articles/',
    category: 'Технологии',
    accent: '#38bdf8',
  },
  {
    id: 'bm-mdn',
    title: 'MDN Docs',
    url: 'https://developer.mozilla.org/ru/',
    category: 'Разработка',
    accent: '#f472b6',
  },
  {
    id: 'bm-hn',
    title: 'Hacker News',
    url: 'https://news.ycombinator.com/',
    category: 'Новости',
    accent: '#fbbf24',
  },
  {
    id: 'bm-example',
    title: 'Example Web',
    url: 'https://example.com/',
    category: 'Тест',
    accent: '#34d399',
  },
];

export const DEFAULT_ADBLOCK_SETTINGS: AdBlockSettings = {
  enabled: true,
  level: 'strict',
  categories: {
    ads: true,
    trackers: true,
    popups: true,
    miners: true,
    cookies: true,
  },
  disabledHosts: [],
  customRules: [],
  readerTheme: 'cyber',
};

export const INITIAL_SHIELD_STATS: TotalShieldStats = {
  ads: 0,
  trackers: 0,
  popups: 0,
  miners: 0,
  cookies: 0,
  savedKb: 0,
  savedMs: 0,
};

export const ACCENT_PRESETS: Array<{id: AccentTheme; label: string; primary: string; secondary: string}> = [
  {id: 'cyan', label: 'Кибер-циан', primary: '#00f0ff', secondary: '#ff2a85'},
  {id: 'magenta', label: 'Токио-маджента', primary: '#ff2e93', secondary: '#a855f7'},
  {id: 'amber', label: 'Нео-янтарь', primary: '#ffb800', secondary: '#00e5ff'},
];

export const CATEGORY_LABELS: Record<FilterCategory, string> = {
  ads: 'Реклама',
  trackers: 'Трекеры',
  popups: 'Всплывающие окна',
  miners: 'Майнеры',
  cookies: 'Баннеры куки',
};

export const ADTEST_SIMULATED_BLOCKED: BlockedEntry[] = [
  {
    id: 'sim-1',
    target: 'pagead2.googlesyndication.com',
    category: 'ads',
    reason: 'Верхний рекламный баннер',
    savedKb: 148,
  },
  {
    id: 'sim-2',
    target: 'an.yandex.ru/rtb-block',
    category: 'ads',
    reason: 'Тизерный блок в тексте',
    savedKb: 112,
  },
  {
    id: 'sim-3',
    target: 'taboola.com/recommendations',
    category: 'ads',
    reason: 'Виджет партнёрских новостей',
    savedKb: 164,
  },
  {
    id: 'sim-4',
    target: 'mc.yandex.ru/metrika',
    category: 'trackers',
    reason: 'Скрипт аналитики поведения',
    savedKb: 44,
  },
  {
    id: 'sim-5',
    target: 'pixel.facebook.com/tr',
    category: 'trackers',
    reason: 'Скрытый пиксель отслеживания 1×1',
    savedKb: 12,
  },
  {
    id: 'sim-6',
    target: 'google-analytics.com/gtag.js',
    category: 'trackers',
    reason: 'Межсайтовый трекер',
    savedKb: 52,
  },
  {
    id: 'sim-7',
    target: 'popads.net/interstitial',
    category: 'popups',
    reason: 'Всплывающее промо-окно',
    savedKb: 96,
  },
  {
    id: 'sim-8',
    target: 'coinhive.com/lib/miner.js',
    category: 'miners',
    reason: 'Скрипт фонового майнинга',
    savedKb: 74,
  },
  {
    id: 'sim-9',
    target: '.cookie-consent-banner',
    category: 'cookies',
    reason: 'Навязчивое окно согласия на куки',
    savedKb: 28,
  },
];

export function extractHost(rawUrl: string): string {
  if (rawUrl === NEWTAB_URL) return 'voltnet://newtab';
  if (rawUrl === ADTEST_URL) return 'demo.voltnet.local';
  if (rawUrl.startsWith(SEARCH_PREFIX)) return 'voltnet://search';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function normalizeOmniboxInput(raw: string): string {
  const input = raw.trim();
  if (!input) return NEWTAB_URL;
  if (input === NEWTAB_URL || input === ADTEST_URL || input.startsWith(SEARCH_PREFIX)) {
    return input;
  }
  if (/^https?:\/\//i.test(input)) {
    return input;
  }
  // Treat domain-like input without spaces as URL
  if (!/\s/.test(input) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(input)) {
    return `https://${input}`;
  }
  return `${SEARCH_PREFIX}${encodeURIComponent(input)}`;
}

export function formatSavedData(kb: number): string {
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)} МБ`;
  }
  return `${Math.round(kb)} КБ`;
}

export function formatSavedTime(ms: number): string {
  if (ms >= 60_000) {
    return `${(ms / 60_000).toFixed(1)} мин`;
  }
  return `${(ms / 1000).toFixed(1)} сек`;
}
