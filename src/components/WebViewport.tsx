import {useEffect, useRef} from 'react';
import {AlertCircle, BookOpen, ExternalLink, Globe, RefreshCw, Search, ShieldCheck} from 'lucide-react';
import type {
  AdBlockSettings,
  BookmarkItem,
  BrowserTab,
  PerformanceSettings,
  SearchEngineId,
  TotalShieldStats,
} from '../types';
import {
  ADTEST_URL,
  getSearchEngineMeta,
  NEWTAB_URL,
  SEARCH_ENGINES,
  SEARCH_PREFIX,
} from '../data/presets';
import {StartPage} from './StartPage';
import {AdTestPage} from './AdTestPage';

interface WebViewportProps {
  tab: BrowserTab;
  bookmarks: BookmarkItem[];
  stats: TotalShieldStats;
  settings: AdBlockSettings;
  performance: PerformanceSettings;
  searchEngine: SearchEngineId;
  sleepingTabsCount: number;
  shieldActiveForHost: boolean;
  onNavigate: (input: string) => void;
  onSearchWithEngine: (query: string, engine: SearchEngineId) => void;
  onSelectSearchEngine: (engine: SearchEngineId) => void;
  onToggleGamerMode: () => void;
  onToggleLiteMode: () => void;
  onFreeRam: () => void;
  onReload: () => void;
  onOpenShield: () => void;
  onToggleHostShield: () => void;
  onToggleReaderMode: () => void;
  onAddBookmark: (title: string, url: string) => void;
  onDeleteBookmark: (id: string) => void;
}

export function WebViewport({
  tab,
  bookmarks,
  stats,
  settings,
  performance,
  searchEngine,
  sleepingTabsCount,
  shieldActiveForHost,
  onNavigate,
  onSearchWithEngine,
  onSelectSearchEngine,
  onToggleGamerMode,
  onToggleLiteMode,
  onFreeRam,
  onReload,
  onOpenShield,
  onToggleHostShield,
  onToggleReaderMode,
  onAddBookmark,
  onDeleteBookmark,
}: WebViewportProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Intercept anchor clicks inside sandboxed srcDoc iframe so links stay inside VoltNet
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !tab.pageData || tab.readerMode) return;

    const bindClicks = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc) return;
        const handleClick = (e: MouseEvent) => {
          const target = e.target as HTMLElement | null;
          const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
          if (!anchor) return;
          const rawHref = anchor.getAttribute('href') || '';
          if (!rawHref || rawHref.startsWith('#')) return;
          if (/^(http|https):\/\//i.test(anchor.href)) {
            e.preventDefault();
            onNavigate(anchor.href);
          }
        };
        doc.addEventListener('click', handleClick);
        return () => doc.removeEventListener('click', handleClick);
      } catch {
        return undefined;
      }
    };

    let cleanup: (() => void) | undefined;
    const onLoad = () => {
      cleanup?.();
      cleanup = bindClicks();
    };
    iframe.addEventListener('load', onLoad);
    cleanup = bindClicks();

    return () => {
      iframe.removeEventListener('load', onLoad);
      cleanup?.();
    };
  }, [tab.pageData, tab.readerMode, onNavigate]);

  // Built-in Start Page
  if (tab.url === NEWTAB_URL) {
    return (
      <StartPage
        bookmarks={bookmarks}
        stats={stats}
        adblockEnabled={settings.enabled}
        incognito={tab.incognito}
        performance={performance}
        sleepingTabsCount={sleepingTabsCount}
        onNavigate={onNavigate}
        onSelectSearchEngine={onSelectSearchEngine}
        onToggleGamerMode={onToggleGamerMode}
        onToggleLiteMode={onToggleLiteMode}
        onFreeRam={onFreeRam}
        onOpenShield={onOpenShield}
        onAddBookmark={onAddBookmark}
        onDeleteBookmark={onDeleteBookmark}
      />
    );
  }

  // Built-in AdBlock Demo Page
  if (tab.url === ADTEST_URL) {
    return (
      <AdTestPage
        shieldActiveForHost={shieldActiveForHost}
        settings={settings}
        onToggleHostShield={onToggleHostShield}
        onOpenShield={onOpenShield}
      />
    );
  }

  // Loading state
  if (tab.loading) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-[var(--accent-primary)]" />
        <p className="mt-4 text-sm font-medium text-slate-200">Загрузка и фильтрация страницы...</p>
        <p className="mt-1 max-w-md truncate font-mono text-xs text-slate-500">{tab.url}</p>
      </div>
    );
  }

  // Error state
  if (tab.error) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center animate-cyber-in">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <AlertCircle className="h-7 w-7" />
        </span>
        <h2 className="cyber-headline mt-4 text-xl font-semibold text-white">Не удалось открыть страницу</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">{tab.error}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReload}
            className="neon-accent-bg flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Повторить</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate(NEWTAB_URL)}
            className="flex h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-slate-200 hover:border-[var(--border-neon)]"
          >
            <span>На главную</span>
          </button>
        </div>
      </div>
    );
  }

  // Search results view
  if (tab.url.startsWith(SEARCH_PREFIX) && tab.searchData) {
    const {query, engine, results, blockedAds, directUrl, error} = tab.searchData;
    const engineMeta = getSearchEngineMeta(engine || searchEngine);
    return (
      <div className="min-h-full bg-[var(--bg-canvas)] px-4 py-6 sm:px-6 animate-cyber-in">
        <div className="mx-auto max-w-3xl">
          <div className="border-b border-[var(--border-subtle)] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <Search className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>
                  {engineMeta.label}: <strong className="text-white">«{query}»</strong>
                </span>
              </div>
              {blockedAds > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-[var(--accent-primary)]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Скрыто рекламы: {blockedAds}</span>
                </div>
              )}
            </div>

            {/* One-tap switch to another search engine */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {SEARCH_ENGINES.map((item) => {
                const active = item.id === engineMeta.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSearchWithEngine(query, item.id)}
                    className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[var(--border-neon)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
              <p>{error}</p>
              {directUrl && (
                <a
                  href={directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--accent-ink)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Открыть {engineMeta.label} напрямую</span>
                </a>
              )}
            </div>
          )}

          {!error && directUrl && results.length > 0 && (
            <div className="mt-3 flex justify-end">
              <a
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[var(--accent-primary)]"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Полная выдача {engineMeta.label}</span>
              </a>
            </div>
          )}

          {!error && results.length === 0 && (
            <div className="mt-8 rounded-2xl cyber-surface p-6 text-center text-sm text-slate-400">
              По этому запросу ничего не найдено. Попробуйте другой поисковик выше.
            </div>
          )}

          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {results.map((item, idx) => (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => onNavigate(item.url)}
                className="group block w-full py-4 text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Globe className="h-3.5 w-3.5 text-slate-500" />
                  <span className="truncate font-mono">{item.domain}</span>
                </div>
                <h3 className="mt-1 text-base font-semibold text-[var(--accent-primary)] group-hover:underline">
                  {item.title}
                </h3>
                {item.snippet && (
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-300">{item.snippet}</p>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Reader Mode view for fetched web page
  if (tab.pageData && tab.readerMode) {
    const {reader, finalUrl} = tab.pageData;
    return (
      <div className="min-h-full bg-[#090c14] px-4 py-8 text-slate-100 sm:px-6 animate-cyber-in">
        <article className="mx-auto max-w-2xl">
          <div className="mb-4 flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5 text-[var(--accent-primary)]">
              <BookOpen className="h-3.5 w-3.5" />
              Режим чтения · {reader.readingMinutes} мин
            </span>
            <button
              type="button"
              onClick={onToggleReaderMode}
              className="text-slate-300 underline-offset-4 hover:text-white hover:underline"
            >
              Показать страницу
            </button>
          </div>
          <h1 className="cyber-headline text-2xl font-bold leading-tight text-white sm:text-3xl">
            {reader.title}
          </h1>
          {reader.byline && <p className="mt-2 text-xs text-slate-400">{reader.byline}</p>}
          <p className="mt-1 truncate font-mono text-xs text-slate-500">{finalUrl}</p>

          <div className="mt-6 space-y-4 text-[16px] leading-relaxed text-slate-200">
            {reader.blocks.length === 0 ? (
              <p className="text-slate-400">
                Не удалось выделить основной текст для режима чтения. Переключитесь на обычное отображение страницы.
              </p>
            ) : (
              reader.blocks.map((block, i) => {
                if (block.type === 'heading') {
                  return (
                    <h2 key={i} className="cyber-headline pt-3 text-xl font-semibold text-white">
                      {block.text}
                    </h2>
                  );
                }
                if (block.type === 'quote') {
                  return (
                    <blockquote
                      key={i}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-slate-300 italic"
                    >
                      {block.text}
                    </blockquote>
                  );
                }
                if (block.type === 'list') {
                  return (
                    <ul key={i} className="list-disc space-y-1.5 pl-5 text-slate-200">
                      {(block.items || []).map((li, j) => (
                        <li key={j}>{li}</li>
                      ))}
                    </ul>
                  );
                }
                return <p key={i}>{block.text}</p>;
              })
            )}
          </div>
        </article>
      </div>
    );
  }

  // Sandboxed fetched webpage iframe (NO allow-scripts for security; allow-same-origin allows parent click interception)
  if (tab.pageData) {
    return (
      <div className="h-full w-full bg-[#080b12]">
        <iframe
          ref={iframeRef}
          title={tab.pageData.title}
          srcDoc={tab.pageData.html}
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          className="h-full w-full border-0 bg-[#080b12]"
        />
      </div>
    );
  }

  // Standalone Android APK fallback: direct site frame with external browser open bar
  if (tab.directFrameUrl) {
    return (
      <div className="flex h-full w-full flex-col bg-[#080b12]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-slate-300">
          <span className="truncate font-mono text-[11px] text-slate-400">
            Прямой просмотр (без прокси)
          </span>
          <a
            href={tab.directFrameUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-ink)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Открыть сайт</span>
          </a>
        </div>
        <iframe
          title={tab.title}
          src={tab.directFrameUrl}
          referrerPolicy="no-referrer"
          className="min-h-0 flex-1 w-full border-0 bg-white"
        />
      </div>
    );
  }

  return null;
}
