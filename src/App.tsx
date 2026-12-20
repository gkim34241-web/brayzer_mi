import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Download,
  EyeOff,
  Gamepad2,
  Home,
  Lock,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AccentTheme,
  AdBlockSettings,
  BlockedEntry,
  BookmarkItem,
  BrowserTab,
  FilterCategory,
  HistoryItem,
  LoadedPage,
  PerformanceSettings,
  ProtectionLevel,
  ReaderTheme,
  SearchEngineId,
  TotalShieldStats,
} from './types';
import {
  ADTEST_SIMULATED_BLOCKED,
  ADTEST_URL,
  DEFAULT_ADBLOCK_SETTINGS,
  DEFAULT_BOOKMARKS,
  DEFAULT_PERFORMANCE_SETTINGS,
  extractHost,
  INITIAL_SHIELD_STATS,
  NEWTAB_URL,
  normalizeOmniboxInput,
  SEARCH_ENGINES,
  SEARCH_PREFIX,
} from './data/presets';
import {useOnlineStatus, usePWAInstall} from './hooks/usePWAInstall';
import {WebViewport} from './components/WebViewport';
import {AdBlockSheet} from './components/AdBlockSheet';
import {TabsDrawer} from './components/TabsDrawer';
import {LibrarySheet} from './components/LibrarySheet';
import {
  fetchWikipediaPageDirect,
  isLikelyStandaloneMobile,
  resolveApiUrl,
  searchDirectClient,
} from './services/clientSearch';

const STORAGE_KEYS = {
  bookmarks: 'voltnet_bookmarks_v1',
  history: 'voltnet_history_v1',
  settings: 'voltnet_adblock_v1',
  stats: 'voltnet_stats_v1',
  accent: 'voltnet_accent_v1',
  perf: 'voltnet_perf_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createTab(url = NEWTAB_URL, incognito = false): BrowserTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    url,
    title: url === NEWTAB_URL ? 'Новая вкладка' : extractHost(url),
    favicon: '',
    incognito,
    history: [url],
    historyIndex: 0,
    loading: false,
    error: null,
    pageData: null,
    searchData: null,
    blocked: [],
    savedKb: 0,
    savedMs: 0,
    readerMode: false,
    hibernated: false,
    lastActiveAt: Date.now(),
  };
}

function computeAdTestBlocked(
  settings: AdBlockSettings,
  shieldActiveForHost: boolean,
): {blocked: BlockedEntry[]; savedKb: number; savedMs: number} {
  if (!shieldActiveForHost) return {blocked: [], savedKb: 0, savedMs: 0};
  const blocked = ADTEST_SIMULATED_BLOCKED.filter((entry) => {
    if (entry.category === 'cookies' && settings.level === 'basic') return false;
    return settings.categories[entry.category];
  });
  const savedKb = blocked.reduce((acc, item) => acc + item.savedKb, 0);
  const savedMs = blocked.length * 140;
  return {blocked, savedKb, savedMs};
}

export default function App() {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [createTab(NEWTAB_URL, false)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readJson<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS),
  );
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    readJson<HistoryItem[]>(STORAGE_KEYS.history, []),
  );
  const [adblock, setAdblock] = useState<AdBlockSettings>(() => ({
    ...DEFAULT_ADBLOCK_SETTINGS,
    ...readJson<Partial<AdBlockSettings>>(STORAGE_KEYS.settings, {}),
  }));
  const [performance, setPerformance] = useState<PerformanceSettings>(() => {
    const saved = readJson<Partial<PerformanceSettings>>(STORAGE_KEYS.perf, {});
    const merged: PerformanceSettings = {
      ...DEFAULT_PERFORMANCE_SETTINGS,
      ...saved,
    };
    const isValidEngine = SEARCH_ENGINES.some((e) => e.id === merged.searchEngine);
    if (!isValidEngine) {
      merged.searchEngine = DEFAULT_PERFORMANCE_SETTINGS.searchEngine;
    }
    return merged;
  });
  const [stats, setStats] = useState<TotalShieldStats>(() =>
    readJson<TotalShieldStats>(STORAGE_KEYS.stats, INITIAL_SHIELD_STATS),
  );
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.accent);
    if (
      saved === 'cyan' ||
      saved === 'magenta' ||
      saved === 'amber' ||
      saved === 'matrix' ||
      saved === 'crimson' ||
      saved === 'violet'
    ) {
      return saved;
    }
    return 'cyan';
  });
  const [fps, setFps] = useState<number>(60);

  const [omniboxValue, setOmniboxValue] = useState('');
  const [omniboxFocused, setOmniboxFocused] = useState(false);

  const [shieldOpen, setShieldOpen] = useState(false);
  const [tabsOpen, setTabsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySection, setLibrarySection] = useState<'bookmarks' | 'history' | 'settings'>('bookmarks');

  const omniboxInputRef = useRef<HTMLInputElement | null>(null);
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, install} = usePWAInstall();

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );

  const sleepingTabsCount = useMemo(
    () => tabs.filter((t) => t.hibernated).length,
    [tabs],
  );

  // Sync neon accent theme & 2 GB RAM lite mode onto document root
  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accentTheme);
    try {
      localStorage.setItem(STORAGE_KEYS.accent, accentTheme);
    } catch {
      // ignore storage quota errors
    }
  }, [accentTheme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-lite', performance.liteMode ? 'true' : 'false');
    try {
      localStorage.setItem(STORAGE_KEYS.perf, JSON.stringify(performance));
    } catch {
      // ignore
    }
  }, [performance]);

  // Real FPS meter when Gamer Mode + showFps are both enabled
  useEffect(() => {
    if (!performance.gamerMode || !performance.showFps) return;
    let rafId = 0;
    let frames = 0;
    let lastTime = window.performance.now();
    const tick = (now: number) => {
      frames += 1;
      if (now - lastTime >= 1000) {
        setFps(Math.round((frames * 1000) / (now - lastTime)));
        frames = 0;
        lastTime = now;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [performance.gamerMode, performance.showFps]);

  // Persist user data locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(adblock));
    } catch {
      // ignore
    }
  }, [adblock]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
    } catch {
      // ignore
    }
  }, [stats]);

  // Keep omnibox synced with active tab URL when not typing
  useEffect(() => {
    if (omniboxFocused) return;
    if (activeTab.url === NEWTAB_URL) {
      setOmniboxValue('');
    } else if (activeTab.url.startsWith(SEARCH_PREFIX)) {
      setOmniboxValue(decodeURIComponent(activeTab.url.slice(SEARCH_PREFIX.length)));
    } else {
      setOmniboxValue(activeTab.url);
    }
  }, [activeTab.url, activeTab.id, omniboxFocused]);

  const currentHost = extractHost(activeTab.url);
  const isInternalPage = activeTab.url === NEWTAB_URL || activeTab.url.startsWith(SEARCH_PREFIX);
  const shieldActiveForHost =
    adblock.enabled && !adblock.disabledHosts.includes(currentHost);

  const isBookmarked = useMemo(
    () =>
      activeTab.url !== NEWTAB_URL &&
      !activeTab.url.startsWith(SEARCH_PREFIX) &&
      bookmarks.some((b) => b.url === activeTab.url),
    [bookmarks, activeTab.url],
  );

  // Accumulate shield stats helper
  const recordBlockedStats = useCallback((entries: BlockedEntry[], savedKb: number, savedMs: number) => {
    if (entries.length === 0) return;
    setStats((prev) => {
      const next = {...prev};
      for (const e of entries) {
        next[e.category] += 1;
      }
      next.savedKb += savedKb;
      next.savedMs += savedMs;
      return next;
    });
  }, []);

  const recordHistory = useCallback((title: string, url: string, incognito: boolean) => {
    if (incognito || url === NEWTAB_URL) return;
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.url !== url);
      return [
        {
          id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: title || extractHost(url),
          url,
          visitedAt: Date.now(),
        },
        ...filtered,
      ].slice(0, 80);
    });
  }, []);

  const updateTab = useCallback((tabId: string, updater: (tab: BrowserTab) => BrowserTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const loadUrlIntoTab = useCallback(
    async (
      tabId: string,
      url: string,
      optionsOverride?: AdBlockSettings,
      pushHistory = true,
      engineOverride?: SearchEngineId,
    ) => {
      const targetTab = tabs.find((t) => t.id === tabId);
      const isIncognito = targetTab?.incognito ?? false;
      const effectiveSettings = optionsOverride || adblock;
      const effectiveEngine = engineOverride || performance.searchEngine;
      const host = extractHost(url);
      const hostEnabled =
        effectiveSettings.enabled && !effectiveSettings.disabledHosts.includes(host);

      const applyHistory = (t: BrowserTab): Pick<BrowserTab, 'history' | 'historyIndex'> => {
        if (!pushHistory) return {history: t.history, historyIndex: t.historyIndex};
        const base = t.history.slice(0, t.historyIndex + 1);
        if (base[base.length - 1] === url) return {history: base, historyIndex: base.length - 1};
        const next = [...base, url].slice(-40);
        return {history: next, historyIndex: next.length - 1};
      };

      // Built-in Start Page
      if (url === NEWTAB_URL) {
        updateTab(tabId, (t) => ({
          ...t,
          ...applyHistory(t),
          url,
          title: 'Новая вкладка',
          loading: false,
          error: null,
          pageData: null,
          searchData: null,
          blocked: [],
          savedKb: 0,
          savedMs: 0,
          readerMode: false,
        }));
        return;
      }

      // Built-in Interactive AdBlock Test Page
      if (url === ADTEST_URL) {
        const sim = computeAdTestBlocked(effectiveSettings, hostEnabled);
        updateTab(tabId, (t) => ({
          ...t,
          ...applyHistory(t),
          url,
          title: 'Тест блокировщика',
          loading: false,
          error: null,
          pageData: null,
          searchData: null,
          blocked: sim.blocked,
          savedKb: sim.savedKb,
          savedMs: sim.savedMs,
          readerMode: false,
        }));
        recordBlockedStats(sim.blocked, sim.savedKb, sim.savedMs);
        recordHistory('Тест блокировщика VoltNet', url, isIncognito);
        return;
      }

      // Live Ad-Free Multi-Engine Search (with automatic standalone APK fallback)
      if (url.startsWith(SEARCH_PREFIX)) {
        const q = decodeURIComponent(url.slice(SEARCH_PREFIX.length));
        updateTab(tabId, (t) => ({
          ...t,
          ...applyHistory(t),
          url,
          title: `Поиск: ${q}`,
          loading: true,
          error: null,
          pageData: null,
          searchData: null,
          directFrameUrl: null,
          blocked: [],
          savedKb: 0,
          savedMs: 0,
          readerMode: false,
          hibernated: false,
          lastActiveAt: Date.now(),
        }));

        const hasCustomProxy = Boolean(performance.apiBaseUrl?.trim());
        const useDirectOnly = isLikelyStandaloneMobile() && !hasCustomProxy;

        if (useDirectOnly) {
          const directResult = await searchDirectClient(q, effectiveEngine);
          updateTab(tabId, (t) => ({
            ...t,
            loading: false,
            hibernated: false,
            searchData: directResult,
          }));
          recordHistory(`Поиск: ${q}`, url, isIncognito);
          return;
        }

        try {
          const searchEndpoint = resolveApiUrl(
            `/api/search?q=${encodeURIComponent(q)}&engine=${encodeURIComponent(effectiveEngine)}&adblock=${effectiveSettings.enabled ? '1' : '0'}`,
            performance.apiBaseUrl || '',
          );
          const resp = await fetch(searchEndpoint);
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          if (!resp.ok || !contentType.includes('application/json')) {
            throw new Error('Proxy unavailable');
          }
          const data = (await resp.json()) as {
            query: string;
            engine?: SearchEngineId;
            results: Array<{title: string; url: string; snippet: string; domain: string}>;
            blockedAds: number;
            directUrl?: string;
            error?: string;
          };
          const searchBlocked: BlockedEntry[] = Array.from({length: data.blockedAds || 0}, (_, i) => ({
            id: `sr-${i + 1}`,
            target: 'search-sponsored-ad',
            category: 'ads',
            reason: 'Рекламное объявление в выдаче',
            savedKb: 38,
          }));
          updateTab(tabId, (t) => ({
            ...t,
            loading: false,
            hibernated: false,
            searchData: {
              query: q,
              engine: data.engine || effectiveEngine,
              results: data.results || [],
              blockedAds: data.blockedAds || 0,
              directUrl: data.directUrl,
              error: data.error,
            },
            blocked: searchBlocked,
            savedKb: searchBlocked.length * 38,
            savedMs: searchBlocked.length * 90,
          }));
          recordBlockedStats(searchBlocked, searchBlocked.length * 38, searchBlocked.length * 90);
          recordHistory(`Поиск: ${q}`, url, isIncognito);
        } catch {
          // Seamless fallback directly from device via CORS-friendly APIs
          const directResult = await searchDirectClient(q, effectiveEngine);
          updateTab(tabId, (t) => ({
            ...t,
            loading: false,
            hibernated: false,
            searchData: directResult,
          }));
          recordHistory(`Поиск: ${q}`, url, isIncognito);
        }
        return;
      }

      // Real External Web Page via Ad-Blocking Proxy (or direct APK view)
      updateTab(tabId, (t) => ({
        ...t,
        ...applyHistory(t),
        url,
        title: host,
        loading: true,
        error: null,
        searchData: null,
        directFrameUrl: null,
        readerMode: false,
        hibernated: false,
        lastActiveAt: Date.now(),
      }));

      const hasCustomProxy = Boolean(performance.apiBaseUrl?.trim());
      const useDirectBrowse = isLikelyStandaloneMobile() && !hasCustomProxy;

      if (useDirectBrowse) {
        const wikiPage = await fetchWikipediaPageDirect(url);
        if (wikiPage) {
          updateTab(tabId, (t) => ({
            ...t,
            url: wikiPage.finalUrl,
            title: wikiPage.title,
            loading: false,
            error: null,
            pageData: wikiPage,
            directFrameUrl: null,
            savedKb: wikiPage.savedKb,
            savedMs: wikiPage.savedMs,
          }));
          recordHistory(wikiPage.title, wikiPage.finalUrl, isIncognito);
          return;
        }
        updateTab(tabId, (t) => ({
          ...t,
          loading: false,
          error: null,
          pageData: null,
          directFrameUrl: url,
        }));
        recordHistory(host, url, isIncognito);
        return;
      }

      try {
        const browseEndpoint = resolveApiUrl('/api/browse', performance.apiBaseUrl || '');
        const resp = await fetch(browseEndpoint, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            url,
            adblockEnabled: hostEnabled,
            level: effectiveSettings.level,
            categories: effectiveSettings.categories,
            customRules: effectiveSettings.customRules,
            readerTheme: effectiveSettings.readerTheme,
            blockImages: effectiveSettings.blockImages,
          }),
        });

        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('application/json')) {
          throw new Error('PROXY_UNAVAILABLE');
        }

        const payload = (await resp.json()) as LoadedPage & {error?: string};
        if (!resp.ok || payload.error) {
          throw new Error(payload.error || 'Не удалось загрузить страницу.');
        }

        updateTab(tabId, (t) => ({
          ...t,
          url: payload.finalUrl || url,
          title: payload.title || host,
          favicon: payload.favicon || '',
          loading: false,
          error: null,
          pageData: payload,
          directFrameUrl: null,
          blocked: payload.blocked || [],
          savedKb: payload.savedKb || 0,
          savedMs: payload.savedMs || 0,
        }));
        recordBlockedStats(payload.blocked || [], payload.savedKb || 0, payload.savedMs || 0);
        recordHistory(payload.title || host, payload.finalUrl || url, isIncognito);
      } catch (err) {
        if (err instanceof Error && err.message === 'PROXY_UNAVAILABLE') {
          const wikiPage = await fetchWikipediaPageDirect(url);
          if (wikiPage) {
            updateTab(tabId, (t) => ({
              ...t,
              url: wikiPage.finalUrl,
              title: wikiPage.title,
              loading: false,
              error: null,
              pageData: wikiPage,
              directFrameUrl: null,
              savedKb: wikiPage.savedKb,
              savedMs: wikiPage.savedMs,
            }));
            recordHistory(wikiPage.title, wikiPage.finalUrl, isIncognito);
            return;
          }
          updateTab(tabId, (t) => ({
            ...t,
            loading: false,
            error: null,
            pageData: null,
            directFrameUrl: url,
          }));
          recordHistory(host, url, isIncognito);
          return;
        }
        const message = err instanceof Error ? err.message : 'Не удалось открыть сайт.';
        updateTab(tabId, (t) => ({
          ...t,
          loading: false,
          error: message,
          pageData: null,
          directFrameUrl: null,
        }));
      }
    },
    [tabs, adblock, performance.searchEngine, performance.apiBaseUrl, updateTab, recordBlockedStats, recordHistory],
  );

  // Sync AdTest blocked log live when adblock settings change on that tab
  useEffect(() => {
    if (activeTab.url !== ADTEST_URL) return;
    const sim = computeAdTestBlocked(adblock, shieldActiveForHost);
    updateTab(activeTab.id, (t) => ({
      ...t,
      blocked: sim.blocked,
      savedKb: sim.savedKb,
      savedMs: sim.savedMs,
    }));
  }, [adblock, shieldActiveForHost, activeTab.id, activeTab.url, updateTab]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        omniboxInputRef.current?.focus();
        omniboxInputRef.current?.select();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        const nextTab = createTab(NEWTAB_URL, false);
        setTabs((prev) => [...prev, nextTab]);
        setActiveTabId(nextTab.id);
      } else if (e.key === 'Escape') {
        setShieldOpen(false);
        setTabsOpen(false);
        setLibraryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavigate = useCallback(
    (rawInput: string) => {
      const normalized = normalizeOmniboxInput(rawInput);
      setOmniboxFocused(false);
      omniboxInputRef.current?.blur();
      void loadUrlIntoTab(activeTab.id, normalized, undefined, true);
    },
    [activeTab.id, loadUrlIntoTab],
  );

  const handleOmniboxSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleNavigate(omniboxValue);
  };

  const canGoBack = activeTab.historyIndex > 0;
  const canGoForward = activeTab.historyIndex < activeTab.history.length - 1;

  const handleBack = () => {
    if (!canGoBack) return;
    const targetIdx = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[targetIdx];
    updateTab(activeTab.id, (t) => ({...t, historyIndex: targetIdx}));
    void loadUrlIntoTab(activeTab.id, targetUrl, undefined, false);
  };

  const handleForward = () => {
    if (!canGoForward) return;
    const targetIdx = activeTab.historyIndex + 1;
    const targetUrl = activeTab.history[targetIdx];
    updateTab(activeTab.id, (t) => ({...t, historyIndex: targetIdx}));
    void loadUrlIntoTab(activeTab.id, targetUrl, undefined, false);
  };

  const handleReload = () => {
    void loadUrlIntoTab(activeTab.id, activeTab.url, undefined, false);
  };

  const freeBackgroundRam = useCallback(
    (keepTabId = activeTabId) => {
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id === keepTabId) return tab;
          if (!tab.pageData && !tab.searchData) return tab;
          return {
            ...tab,
            pageData: null,
            searchData: null,
            hibernated: true,
          };
        }),
      );
    },
    [activeTabId],
  );

  const handleSelectTab = useCallback(
    (id: string) => {
      setActiveTabId(id);
      const target = tabs.find((t) => t.id === id);
      if (target) {
        updateTab(id, (t) => ({...t, lastActiveAt: Date.now()}));
        if (target.hibernated && target.url !== NEWTAB_URL) {
          void loadUrlIntoTab(id, target.url, undefined, false);
        }
      }
      if (performance.autoSleepTabs) {
        setTabs((prev) => {
          const heavy = prev
            .filter((t) => t.id !== id && (t.pageData || t.searchData))
            .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
          const toSleep = new Set(heavy.slice(Math.max(0, performance.maxActiveTabs - 1)).map((t) => t.id));
          if (toSleep.size === 0) return prev;
          return prev.map((t) =>
            toSleep.has(t.id) ? {...t, pageData: null, searchData: null, hibernated: true} : t,
          );
        });
      }
    },
    [tabs, performance.autoSleepTabs, performance.maxActiveTabs, updateTab, loadUrlIntoTab],
  );

  const handleSearchWithEngine = useCallback(
    (query: string, engine: SearchEngineId) => {
      setPerformance((prev) => ({...prev, searchEngine: engine}));
      const url = `${SEARCH_PREFIX}${encodeURIComponent(query)}`;
      void loadUrlIntoTab(activeTab.id, url, undefined, false, engine);
    },
    [activeTab.id, loadUrlIntoTab],
  );

  const handleUpdatePerformance = useCallback(
    (patch: Partial<PerformanceSettings>) => {
      setPerformance((prev) => {
        const next = {...prev, ...patch};
        if (patch.gamerMode === true) {
          freeBackgroundRam(activeTabId);
        }
        return next;
      });
    },
    [freeBackgroundRam, activeTabId],
  );

  const handleToggleGamerMode = useCallback(() => {
    handleUpdatePerformance({gamerMode: !performance.gamerMode});
  }, [handleUpdatePerformance, performance.gamerMode]);

  const handleToggleLiteMode = useCallback(() => {
    handleUpdatePerformance({liteMode: !performance.liteMode});
  }, [handleUpdatePerformance, performance.liteMode]);

  const handleNewTab = (incognito = false) => {
    const nextTab = createTab(NEWTAB_URL, incognito);
    setTabs((prev) => {
      const updated = [...prev, nextTab];
      if (!performance.autoSleepTabs) return updated;
      const heavy = updated
        .filter((t) => t.id !== nextTab.id && (t.pageData || t.searchData))
        .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      const toSleep = new Set(heavy.slice(Math.max(0, performance.maxActiveTabs - 1)).map((t) => t.id));
      if (toSleep.size === 0) return updated;
      return updated.map((t) =>
        toSleep.has(t.id) ? {...t, pageData: null, searchData: null, hibernated: true} : t,
      );
    });
    setActiveTabId(nextTab.id);
  };

  const handleCloseTab = (id: string) => {
    setTabs((prev) => {
      if (prev.length === 1) {
        const fresh = createTab(NEWTAB_URL, false);
        setActiveTabId(fresh.id);
        return [fresh];
      }
      const idx = prev.findIndex((t) => t.id === id);
      const filtered = prev.filter((t) => t.id !== id);
      if (id === activeTabId) {
        const fallback = filtered[Math.max(0, idx - 1)] || filtered[0];
        setActiveTabId(fallback.id);
      }
      return filtered;
    });
  };

  const handleToggleBookmark = () => {
    if (activeTab.url === NEWTAB_URL || activeTab.url.startsWith(SEARCH_PREFIX)) return;
    if (isBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.url !== activeTab.url));
    } else {
      setBookmarks((prev) => [
        {
          id: `bm-${Date.now()}`,
          title: activeTab.title || extractHost(activeTab.url),
          url: activeTab.url,
          category: 'Закладка',
          accent: '#00f0ff',
        },
        ...prev,
      ]);
    }
  };

  const handleAddBookmark = (title: string, urlInput: string) => {
    const normalized = normalizeOmniboxInput(urlInput);
    if (normalized.startsWith(SEARCH_PREFIX)) return;
    setBookmarks((prev) => [
      {
        id: `bm-${Date.now()}`,
        title: title || extractHost(normalized),
        url: normalized,
        category: 'Закладка',
        accent: '#00f0ff',
      },
      ...prev.filter((b) => b.url !== normalized),
    ]);
  };

  const handleDeleteBookmark = (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const updateAdBlockAndReload = (updater: (prev: AdBlockSettings) => AdBlockSettings) => {
    const next = updater(adblock);
    setAdblock(next);
    if (activeTab.url.startsWith('http://') || activeTab.url.startsWith('https://')) {
      void loadUrlIntoTab(activeTab.id, activeTab.url, next, false);
    }
  };

  const handleToggleGlobalShield = () => {
    updateAdBlockAndReload((prev) => ({...prev, enabled: !prev.enabled}));
  };

  const handleToggleHostShield = () => {
    updateAdBlockAndReload((prev) => {
      const exists = prev.disabledHosts.includes(currentHost);
      return {
        ...prev,
        disabledHosts: exists
          ? prev.disabledHosts.filter((h) => h !== currentHost)
          : [...prev.disabledHosts, currentHost],
      };
    });
  };

  const handleSetLevel = (level: ProtectionLevel) => {
    updateAdBlockAndReload((prev) => ({...prev, level}));
  };

  const handleToggleCategory = (category: FilterCategory) => {
    updateAdBlockAndReload((prev) => ({
      ...prev,
      categories: {...prev.categories, [category]: !prev.categories[category]},
    }));
  };

  const handleAddCustomRule = (rule: string) => {
    updateAdBlockAndReload((prev) => ({
      ...prev,
      customRules: prev.customRules.includes(rule) ? prev.customRules : [...prev.customRules, rule],
    }));
  };

  const handleRemoveCustomRule = (rule: string) => {
    updateAdBlockAndReload((prev) => ({
      ...prev,
      customRules: prev.customRules.filter((r) => r !== rule),
    }));
  };

  const handleChangeReaderTheme = (readerTheme: ReaderTheme) => {
    updateAdBlockAndReload((prev) => ({...prev, readerTheme}));
  };

  const handleToggleBlockImages = () => {
    updateAdBlockAndReload((prev) => ({...prev, blockImages: !prev.blockImages}));
  };

  const suggestions = useMemo(() => {
    if (!omniboxFocused) return [];
    const q = omniboxValue.trim().toLowerCase();
    const combined = [
      ...bookmarks.map((b) => ({title: b.title, url: b.url, kind: 'Закладка'})),
      ...history.map((h) => ({title: h.title, url: h.url, kind: 'История'})),
    ];
    const seen = new Set<string>();
    return combined
      .filter((item) => {
        if (seen.has(item.url)) return false;
        if (!q || item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)) {
          seen.add(item.url);
          return true;
        }
        return false;
      })
      .slice(0, 6);
  }, [omniboxFocused, omniboxValue, bookmarks, history]);

  const activeBlockedCount = activeTab.blocked.length;

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-slate-100">
      {/* Desktop tab strip — collapses in Gamer Mode for max screen space */}
      <div
        className={`h-10 shrink-0 items-end gap-1 border-b border-[var(--border-subtle)] bg-[#05070c] px-2 pt-1 ${
          performance.gamerMode ? 'hidden' : 'hidden lg:flex'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`group flex h-8 max-w-[220px] min-w-[120px] shrink-0 items-center justify-between gap-2 rounded-t-xl border border-b-0 px-3 text-xs transition-colors ${
                  isActive
                    ? 'border-[var(--border-neon)] bg-[var(--bg-surface)] text-white'
                    : 'border-transparent bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  {tab.incognito && <EyeOff className="h-3 w-3 shrink-0 text-[var(--accent-secondary)]" />}
                  <span className={`truncate ${tab.hibernated ? 'opacity-60' : ''}`}>
                    {tab.title || 'Новая вкладка'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseTab(tab.id)}
                  aria-label={`Закрыть вкладку ${tab.title}`}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => handleNewTab(false)}
          aria-label="Открыть новую вкладку"
          className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => handleNewTab(true)}
          aria-label="Открыть вкладку инкогнито"
          title="Вкладка инкогнито"
          className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-[var(--accent-secondary)]"
        >
          <EyeOff className="h-4 w-4" />
        </button>
      </div>

      {/* Top Omnibox / Browser Toolbar */}
      <header className="pt-safe relative z-30 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="flex h-[52px] items-center gap-1.5 px-2 sm:px-3">
          {/* Desktop navigation buttons */}
          <div className="hidden items-center gap-0.5 lg:flex">
            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              aria-label="Назад"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-30"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleForward}
              disabled={!canGoForward}
              aria-label="Вперёд"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-30"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleReload}
              aria-label="Обновить страницу"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${activeTab.loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(NEWTAB_URL)}
              aria-label="Главная страница"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              <Home className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile home / incognito shortcut */}
          <button
            type="button"
            onClick={() => handleNavigate(NEWTAB_URL)}
            aria-label="На главную"
            className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/5 lg:hidden"
          >
            {activeTab.incognito ? (
              <EyeOff className="h-4 w-4 text-[var(--accent-secondary)]" />
            ) : (
              <Home className="h-4 w-4" />
            )}
          </button>

          {/* Smart Omnibox */}
          <form onSubmit={handleOmniboxSubmit} className="relative min-w-0 flex-1">
            <div
              className={`flex h-9 items-center gap-2 rounded-xl border px-2.5 transition-colors sm:h-10 ${
                omniboxFocused
                  ? 'border-[var(--border-neon)] bg-[var(--bg-canvas)] neon-ring'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
              }`}
            >
              {activeTab.url.startsWith('https://') && !omniboxFocused ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
              ) : null}
              <input
                ref={omniboxInputRef}
                type="text"
                value={omniboxValue}
                onChange={(e) => setOmniboxValue(e.target.value)}
                onFocus={(e) => {
                  setOmniboxFocused(true);
                  e.currentTarget.select();
                }}
                onBlur={() => {
                  window.setTimeout(() => setOmniboxFocused(false), 160);
                }}
                placeholder="Поиск или адрес сайта"
                aria-label="Адресная строка"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-400 focus:outline-none sm:text-[13px]"
              />
              {omniboxValue && omniboxFocused && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setOmniboxValue('')}
                  aria-label="Очистить адресную строку"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {activeTab.pageData && !omniboxFocused && (
                <button
                  type="button"
                  onClick={() =>
                    updateTab(activeTab.id, (t) => ({...t, readerMode: !t.readerMode}))
                  }
                  aria-label="Режим чтения"
                  title="Режим чтения"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    activeTab.readerMode
                      ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Omnibox dropdown suggestions */}
            {omniboxFocused && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-[var(--border-neon)] bg-[var(--bg-surface)] shadow-2xl">
                {suggestions.map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleNavigate(item.url)}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-2 text-left last:border-b-0 hover:bg-white/5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">{item.title}</div>
                      <div className="truncate font-mono text-[11px] text-slate-400">{item.url}</div>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">{item.kind}</span>
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Shield button with live blocked count */}
          <button
            type="button"
            onClick={() => setShieldOpen(true)}
            aria-label="Открыть блокировщик рекламы"
            className="relative flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 transition-colors hover:bg-white/5"
          >
            {shieldActiveForHost ? (
              <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
            ) : (
              <ShieldOff className="h-5 w-5 text-amber-400" />
            )}
            {activeBlockedCount > 0 && (
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)]">
                {activeBlockedCount}
              </span>
            )}
          </button>

          {/* Gamer mode quick toggle */}
          <button
            type="button"
            onClick={handleToggleGamerMode}
            aria-label="Переключить игровой режим"
            title="Игровой режим"
            className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/5 sm:flex ${
              performance.gamerMode
                ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Gamepad2 className="h-5 w-5" />
          </button>

          {/* Mobile reload */}
          <button
            type="button"
            onClick={handleReload}
            aria-label="Обновить"
            className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/5 lg:hidden"
          >
            <RefreshCw className={`h-4 w-4 ${activeTab.loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Desktop right actions */}
          <div className="hidden items-center gap-1 lg:flex">
            <button
              type="button"
              onClick={handleToggleBookmark}
              disabled={isInternalPage}
              aria-label="Добавить в закладки"
              className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-white/5 disabled:opacity-30 ${
                isBookmarked ? 'text-[var(--accent-primary)]' : 'text-slate-300'
              }`}
            >
              <Bookmark className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => {
                  void install();
                }}
                className="neon-accent-bg flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Установить</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLibrarySection('bookmarks');
                setLibraryOpen(true);
              }}
              aria-label="Открыть меню браузера"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Neon loading progress bar */}
        {activeTab.loading && (
          <div className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden bg-transparent">
            <div className="animate-loading-bar h-full w-1/3 bg-[var(--accent-primary)]" />
          </div>
        )}
      </header>

      {/* Main Web Viewport */}
      <main className="relative min-h-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
        <WebViewport
          tab={activeTab}
          bookmarks={bookmarks}
          stats={stats}
          settings={adblock}
          performance={performance}
          searchEngine={performance.searchEngine}
          sleepingTabsCount={sleepingTabsCount}
          shieldActiveForHost={shieldActiveForHost}
          onNavigate={handleNavigate}
          onSearchWithEngine={handleSearchWithEngine}
          onSelectSearchEngine={(engine) => handleUpdatePerformance({searchEngine: engine})}
          onToggleGamerMode={handleToggleGamerMode}
          onToggleLiteMode={handleToggleLiteMode}
          onFreeRam={() => freeBackgroundRam(activeTabId)}
          onReload={handleReload}
          onOpenShield={() => setShieldOpen(true)}
          onToggleHostShield={handleToggleHostShield}
          onToggleReaderMode={() =>
            updateTab(activeTab.id, (t) => ({...t, readerMode: !t.readerMode}))
          }
          onAddBookmark={handleAddBookmark}
          onDeleteBookmark={handleDeleteBookmark}
        />

        {/* Real measured FPS overlay only when Gamer Mode + FPS toggle are active */}
        {performance.gamerMode && performance.showFps && (
          <div className="pointer-events-none fixed right-3 top-16 z-40 rounded-lg border border-[var(--border-neon)] bg-[#07090f]/90 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)] lg:top-14">
            {fps} FPS
          </div>
        )}
      </main>

      {/* Mobile Android Thumb-Zone Bottom Navigation Bar */}
      <nav
        aria-label="Навигация браузера"
        className="pb-safe z-30 shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          <button
            type="button"
            onClick={handleBack}
            disabled={!canGoBack}
            aria-label="Назад"
            className="flex min-h-[44px] items-center justify-center text-slate-200 transition-opacity active:scale-95 disabled:opacity-30"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={!canGoForward}
            aria-label="Вперёд"
            className="flex min-h-[44px] items-center justify-center text-slate-200 transition-opacity active:scale-95 disabled:opacity-30"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNewTab(false)}
            aria-label="Новая вкладка"
            className="flex min-h-[44px] items-center justify-center text-[var(--accent-primary)] transition-transform active:scale-95"
          >
            <Plus className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => setTabsOpen(true)}
            aria-label={`Открытые вкладки (${tabs.length})`}
            className="flex min-h-[44px] items-center justify-center transition-transform active:scale-95"
          >
            <span className="flex h-6 min-w-[24px] items-center justify-center rounded-md border-[1.75px] border-slate-200 px-1 font-mono text-[11px] font-semibold tabular-nums text-white">
              {tabs.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLibrarySection('bookmarks');
              setLibraryOpen(true);
            }}
            aria-label="Меню"
            className="flex min-h-[44px] items-center justify-center text-slate-200 transition-transform active:scale-95"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </nav>

      {/* Offline banner */}
      {!isOnline && (
        <div className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1a1306] px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg lg:bottom-5">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Нет подключения к сети</span>
        </div>
      )}

      {/* Drawers & Sheets */}
      <AdBlockSheet
        open={shieldOpen}
        host={currentHost}
        isInternalPage={isInternalPage}
        shieldActiveForHost={shieldActiveForHost}
        settings={adblock}
        blocked={activeTab.blocked}
        savedKb={activeTab.savedKb}
        savedMs={activeTab.savedMs}
        onClose={() => setShieldOpen(false)}
        onToggleGlobal={handleToggleGlobalShield}
        onToggleHost={handleToggleHostShield}
        onSetLevel={handleSetLevel}
        onToggleCategory={handleToggleCategory}
        onAddCustomRule={handleAddCustomRule}
        onRemoveCustomRule={handleRemoveCustomRule}
        onToggleBlockImages={handleToggleBlockImages}
      />

      <TabsDrawer
        open={tabsOpen}
        tabs={tabs}
        activeTabId={activeTab.id}
        onClose={() => setTabsOpen(false)}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onNewTab={handleNewTab}
        onFreeRam={() => freeBackgroundRam(activeTabId)}
      />

      <LibrarySheet
        key={`${libraryOpen}-${librarySection}`}
        open={libraryOpen}
        initialSection={librarySection}
        bookmarks={bookmarks}
        history={history}
        accentTheme={accentTheme}
        readerTheme={adblock.readerTheme}
        performance={performance}
        blockImages={adblock.blockImages}
        sleepingTabsCount={sleepingTabsCount}
        onClose={() => setLibraryOpen(false)}
        onNavigate={handleNavigate}
        onDeleteBookmark={handleDeleteBookmark}
        onClearHistory={() => setHistory([])}
        onChangeAccent={setAccentTheme}
        onChangeReaderTheme={handleChangeReaderTheme}
        onUpdatePerformance={handleUpdatePerformance}
        onToggleBlockImages={handleToggleBlockImages}
        onFreeRam={() => freeBackgroundRam(activeTabId)}
        onResetStats={() => setStats(INITIAL_SHIELD_STATS)}
      />
    </div>
  );
}
