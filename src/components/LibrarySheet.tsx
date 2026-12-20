import {useState} from 'react';
import {
  Bookmark,
  Cpu,
  Download,
  Gamepad2,
  History,
  Palette,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccentTheme,
  BookmarkItem,
  HistoryItem,
  PerformanceSettings,
  ReaderTheme,
  SearchEngineId,
} from '../types';
import {ACCENT_PRESETS, extractHost, SEARCH_ENGINES} from '../data/presets';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface LibrarySheetProps {
  open: boolean;
  initialSection?: 'bookmarks' | 'history' | 'settings';
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
  accentTheme: AccentTheme;
  readerTheme: ReaderTheme;
  performance: PerformanceSettings;
  blockImages: boolean;
  sleepingTabsCount: number;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onDeleteBookmark: (id: string) => void;
  onClearHistory: () => void;
  onChangeAccent: (accent: AccentTheme) => void;
  onChangeReaderTheme: (theme: ReaderTheme) => void;
  onUpdatePerformance: (patch: Partial<PerformanceSettings>) => void;
  onToggleBlockImages: () => void;
  onFreeRam: () => void;
  onResetStats: () => void;
}

export function LibrarySheet({
  open,
  initialSection = 'bookmarks',
  bookmarks,
  history,
  accentTheme,
  readerTheme,
  performance,
  blockImages,
  sleepingTabsCount,
  onClose,
  onNavigate,
  onDeleteBookmark,
  onClearHistory,
  onChangeAccent,
  onChangeReaderTheme,
  onUpdatePerformance,
  onToggleBlockImages,
  onFreeRam,
  onResetStats,
}: LibrarySheetProps) {
  const [section, setSection] = useState<'bookmarks' | 'history' | 'settings'>(initialSection);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Меню и настройки VoltNet"
        className="animate-sheet-up relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border-neon)] bg-[var(--bg-surface)] text-slate-100 shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="cyber-headline text-lg font-semibold text-white">Меню браузера</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть меню"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1">
            {(
              [
                ['bookmarks', 'Закладки', Bookmark],
                ['history', 'История', History],
                ['settings', 'Настройки', Palette],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  section === id
                    ? 'bg-[var(--bg-elevated)] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe">
          {section === 'bookmarks' && (
            <div className="divide-y divide-[var(--border-subtle)]">
              {bookmarks.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">Закладок пока нет.</p>
              ) : (
                bookmarks.map((bm) => (
                  <div key={bm.id} className="flex items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(bm.url);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-sm font-medium text-white">{bm.title}</div>
                      <div className="truncate font-mono text-xs text-slate-400">{extractHost(bm.url)}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBookmark(bm.id)}
                      aria-label={`Удалить закладку ${bm.title}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-white/5 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'history' && (
            <div>
              {history.length > 0 && (
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 text-xs text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Очистить историю</span>
                  </button>
                </div>
              )}
              <div className="divide-y divide-[var(--border-subtle)]">
                {history.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400">История посещений пуста.</p>
                ) : (
                  history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.url);
                        onClose();
                      }}
                      className="block w-full py-3 text-left transition-colors hover:bg-white/[0.02]"
                    >
                      <div className="truncate text-sm font-medium text-white">{item.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <span className="truncate font-mono">{extractHost(item.url)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 tabular-nums">
                          {new Date(item.visitedAt).toLocaleTimeString('ru-RU', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'settings' && (
            <div className="space-y-6">
              {/* Gamer Mode */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>Игровой режим</span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
                  <button
                    type="button"
                    onClick={() => onUpdatePerformance({gamerMode: !performance.gamerMode})}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">Режим фокуса для игр</div>
                      <div className="text-xs text-slate-400">Скрывает лишние панели и освобождает ОЗУ</div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        performance.gamerMode ? 'text-[var(--accent-primary)]' : 'text-slate-500'
                      }`}
                    >
                      {performance.gamerMode ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePerformance({showFps: !performance.showFps})}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <span className="text-sm text-slate-200">Счётчик FPS в игровом режиме</span>
                    <span
                      className={`text-xs font-semibold ${
                        performance.showFps ? 'text-[var(--accent-primary)]' : 'text-slate-500'
                      }`}
                    >
                      {performance.showFps ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                </div>
              </div>

              {/* 2 GB RAM / 32-bit optimization */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Cpu className="h-3.5 w-3.5" />
                  <span>Оптимизация (32-бит · 2 ГБ ОЗУ)</span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
                  <button
                    type="button"
                    onClick={() => onUpdatePerformance({liteMode: !performance.liteMode})}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">Лёгкий режим интерфейса</div>
                      <div className="text-xs text-slate-400">Отключает размытие, анимации и фон</div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        performance.liteMode ? 'text-[var(--accent-primary)]' : 'text-slate-500'
                      }`}
                    >
                      {performance.liteMode ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePerformance({autoSleepTabs: !performance.autoSleepTabs})}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">Автосон фоновых вкладок</div>
                      <div className="text-xs text-slate-400">Держит в памяти не более {performance.maxActiveTabs} вкладок</div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        performance.autoSleepTabs ? 'text-[var(--accent-primary)]' : 'text-slate-500'
                      }`}
                    >
                      {performance.autoSleepTabs ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleBlockImages}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                  >
                    <span className="text-sm text-slate-200">Не грузить тяжёлые картинки</span>
                    <span
                      className={`text-xs font-semibold ${
                        blockImages ? 'text-[var(--accent-secondary)]' : 'text-slate-500'
                      }`}
                    >
                      {blockImages ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onFreeRam}
                  className="mt-2.5 flex h-10 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-slate-200 hover:border-[var(--border-neon)]"
                >
                  Освободить память фоновых вкладок {sleepingTabsCount > 0 ? `(спят: ${sleepingTabsCount})` : ''}
                </button>
              </div>

              {/* Search engine selector */}
              <div>
                <div className="mb-2 text-xs font-medium text-slate-400">Поисковик по умолчанию</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {SEARCH_ENGINES.map((engine) => {
                    const active = performance.searchEngine === engine.id;
                    return (
                      <button
                        key={engine.id}
                        type="button"
                        onClick={() => onUpdatePerformance({searchEngine: engine.id as SearchEngineId})}
                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[var(--border-neon)] bg-[var(--accent-primary)]/12 text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="text-xs font-semibold">{engine.label}</span>
                        <span className="mt-0.5 text-[10px] leading-tight text-slate-400">{engine.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 Neon accent themes */}
              <div>
                <div className="mb-2.5 text-xs font-medium text-slate-400">Неоновая палитра (6 тем)</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ACCENT_PRESETS.map((preset) => {
                    const active = accentTheme === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onChangeAccent(preset.id)}
                        className={`flex min-h-[56px] flex-col items-start justify-center rounded-2xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[var(--border-neon)] bg-[var(--bg-elevated)] text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full" style={{backgroundColor: preset.primary}} />
                          <span className="h-3 w-3 rounded-full" style={{backgroundColor: preset.secondary}} />
                        </div>
                        <span className="mt-1.5 text-xs font-medium">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Webpage display theme */}
              <div>
                <div className="mb-2.5 text-xs font-medium text-slate-400">Оформление веб-страниц</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['cyber', 'Кибер-тёмная'],
                      ['original', 'Оригинальная'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeReaderTheme(id)}
                      className={`min-h-[44px] rounded-xl border px-3 text-sm font-medium transition-colors ${
                        readerTheme === id
                          ? 'border-[var(--border-neon)] bg-[var(--accent-primary)]/12 text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional backend proxy server URL (for standalone APK) */}
              <div>
                <label
                  htmlFor="voltnet-proxy-url"
                  className="mb-2 block text-xs font-medium text-slate-400"
                >
                  Сервер фильтрации для APK (необязательно)
                </label>
                <input
                  id="voltnet-proxy-url"
                  type="url"
                  value={performance.apiBaseUrl || ''}
                  onChange={(e) => onUpdatePerformance({apiBaseUrl: e.target.value})}
                  placeholder="https://your-voltnet-server.example.com"
                  className="h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[var(--border-neon)] focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                  Без сервера в APK поиск работает напрямую через Википедию и DuckDuckGo, а сайты открываются в прямом режиме.
                </p>
              </div>

              {/* Install as Android PWA */}
              {!isInstalled && (isInstallable || isIOS) && (
                <div>
                  <div className="mb-2.5 text-xs font-medium text-slate-400">Установка на телефон</div>
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={() => {
                        void install();
                      }}
                      className="neon-accent-bg flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold"
                    >
                      <Download className="h-4 w-4" />
                      <span>Установить VoltNet на Android</span>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowIOSGuide((v) => !v)}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-medium text-white"
                      >
                        <Download className="h-4 w-4" />
                        <span>Как добавить на экран «Домой»</span>
                      </button>
                      {showIOSGuide && (
                        <p className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-slate-300">
                          Нажмите кнопку <strong>Поделиться</strong> в панели браузера, затем выберите{' '}
                          <strong>На экран «Домой»</strong>.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Reset stats */}
              <div className="border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={onResetStats}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-sm text-slate-300 transition-colors hover:border-rose-500/40 hover:text-rose-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Сбросить статистику щита</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
