import {useState, type FormEvent} from 'react';
import {
  ArrowRight,
  Bookmark,
  Globe,
  Play,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {BookmarkItem, TotalShieldStats} from '../types';
import {ADTEST_URL, formatSavedData, formatSavedTime} from '../data/presets';

interface StartPageProps {
  bookmarks: BookmarkItem[];
  stats: TotalShieldStats;
  adblockEnabled: boolean;
  incognito: boolean;
  onNavigate: (input: string) => void;
  onOpenShield: () => void;
  onAddBookmark: (title: string, url: string) => void;
  onDeleteBookmark: (id: string) => void;
}

const START_BACKDROP = '/src/assets/images/cyber_start_backdrop_1797760572061.jpg';

export function StartPage({
  bookmarks,
  stats,
  adblockEnabled,
  incognito,
  onNavigate,
  onOpenShield,
  onAddBookmark,
  onDeleteBookmark,
}: StartPageProps) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onNavigate(query.trim());
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    onAddBookmark(newTitle.trim() || newUrl.trim(), newUrl.trim());
    setNewTitle('');
    setNewUrl('');
    setAdding(false);
  };

  const totalBlocked = stats.ads + stats.trackers + stats.popups + stats.miners + stats.cookies;

  return (
    <div className="min-h-full bg-[var(--bg-canvas)] text-slate-100 animate-cyber-in">
      {/* Hero canvas with measured scrim */}
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)]">
        {!bgFailed ? (
          <img
            src={START_BACKDROP}
            alt="Ночной неоновый мегаполис под дождём"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 neon-grid-bg bg-gradient-to-br from-[#091224] via-[#07090f] to-[#1a0920]" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,9,15,0.68) 0%, rgba(7,9,15,0.78) 55%, var(--bg-canvas) 100%)',
          }}
        />

        <div className="relative mx-auto max-w-5xl px-4 pb-10 pt-10 sm:px-6 lg:pb-12 lg:pt-14">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="cyber-headline text-3xl font-bold tracking-tight text-white sm:text-5xl">
              {incognito ? 'Приватная сессия' : 'VoltNet'}
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
              {incognito
                ? 'История и закладки этой вкладки не сохраняются на устройстве.'
                : 'Быстрый просмотр сайтов со встроенной защитой от рекламы, трекеров и всплывающих окон.'}
            </p>

            {/* Primary search & URL box */}
            <form onSubmit={handleSubmit} className="mt-6">
              <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-neon)] bg-[#0b101b]/90 p-1.5 backdrop-blur-md neon-ring">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--accent-primary)]">
                  <Search className="h-5 w-5" />
                </span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск в сети или адрес сайта..."
                  aria-label="Поиск в сети или адрес сайта"
                  className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none sm:text-base"
                />
                <button
                  type="submit"
                  className="neon-accent-bg neon-button-glow flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition-transform active:scale-[0.97]"
                >
                  <span>Открыть</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* 4-column shield stats strip */}
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={onOpenShield}
              className="cyber-surface rounded-2xl p-4 text-left backdrop-blur-md transition-colors hover:border-[var(--border-neon)]"
            >
              <div className="text-xs text-slate-400">Реклама и окна</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-primary)]">
                {stats.ads + stats.popups}
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenShield}
              className="cyber-surface rounded-2xl p-4 text-left backdrop-blur-md transition-colors hover:border-[var(--border-neon)]"
            >
              <div className="text-xs text-slate-400">Трекеры и куки</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {stats.trackers + stats.cookies + stats.miners}
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenShield}
              className="cyber-surface rounded-2xl p-4 text-left backdrop-blur-md transition-colors hover:border-[var(--border-neon)]"
            >
              <div className="text-xs text-slate-400">Сэкономлено трафика</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
                {formatSavedData(stats.savedKb)}
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenShield}
              className="cyber-surface rounded-2xl p-4 text-left backdrop-blur-md transition-colors hover:border-[var(--border-neon)]"
            >
              <div className="text-xs text-slate-400">Сэкономлено времени</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-secondary)]">
                {formatSavedTime(stats.savedMs)}
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Main workspace grid: quick access + interactive AdBlock test */}
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          {/* Quick access bookmarks */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="cyber-headline text-lg font-semibold text-white">Быстрый доступ</h2>
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors hover:border-[var(--border-neon)] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить</span>
              </button>
            </div>

            {adding && (
              <form
                onSubmit={handleAdd}
                className="cyber-surface mb-4 grid gap-3 rounded-2xl p-4 sm:grid-cols-[1fr_1.4fr_auto]"
              >
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Название"
                  className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[var(--border-neon)] focus:outline-none"
                />
                <input
                  type="text"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://example.com"
                  required
                  className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[var(--border-neon)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="neon-accent-bg h-11 rounded-xl px-4 text-sm font-semibold whitespace-nowrap transition-transform active:scale-[0.98]"
                >
                  Сохранить
                </button>
              </form>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {bookmarks.map((bm) => {
                const isAdTest = bm.url === ADTEST_URL;
                return (
                  <div
                    key={bm.id}
                    className="group cyber-surface relative flex flex-col justify-between rounded-2xl p-4 transition-colors hover:border-[var(--border-neon)]"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate(bm.url)}
                      className="flex flex-col items-start text-left"
                    >
                      <span
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[var(--bg-elevated)]"
                        style={{color: bm.accent}}
                      >
                        {isAdTest ? <ShieldCheck className="h-5 w-5" /> : <Globe className="h-5 w-5" />}
                      </span>
                      <span className="mt-3 w-full truncate text-sm font-semibold text-white">{bm.title}</span>
                      <span className="mt-0.5 text-xs text-slate-400">{bm.category}</span>
                    </button>

                    {!isAdTest && (
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        aria-label={`Удалить закладку ${bm.title}`}
                        className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 opacity-100 transition-colors hover:bg-white/5 hover:text-rose-400 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive AdBlock test spotlight */}
          <div className="flex flex-col gap-4">
            <h2 className="cyber-headline text-lg font-semibold text-white">Проверка защиты</h2>
            <div className="cyber-surface flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  {adblockEnabled ? (
                    <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
                  ) : (
                    <Shield className="h-5 w-5 text-amber-400" />
                  )}
                  <span>{adblockEnabled ? 'Блокировщик включён' : 'Блокировщик на паузе'}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Откройте тестовую страницу со статьёй, рекламными баннерами, трекерами и всплывающим окном, чтобы увидеть работу фильтра вживую.
                </p>
                <div className="mt-3 text-xs text-slate-500">
                  Всего заблокировано: <span className="font-mono tabular-nums text-slate-300">{totalBlocked}</span>
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(ADTEST_URL)}
                  className="neon-accent-bg flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
                >
                  <Play className="h-4 w-4" />
                  <span>Запустить тест</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenShield}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-slate-200 transition-colors hover:border-[var(--border-neon)] hover:text-white"
                >
                  <Bookmark className="h-4 w-4" />
                  <span>Настроить фильтры</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
