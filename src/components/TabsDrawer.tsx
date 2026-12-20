import {EyeOff, Globe, Plus, ShieldCheck, X} from 'lucide-react';
import type {BrowserTab} from '../types';
import {ADTEST_URL, extractHost, NEWTAB_URL} from '../data/presets';

interface TabsDrawerProps {
  open: boolean;
  tabs: BrowserTab[];
  activeTabId: string;
  onClose: () => void;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: (incognito?: boolean) => void;
  onFreeRam: () => void;
}

export function TabsDrawer({
  open,
  tabs,
  activeTabId,
  onClose,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onFreeRam,
}: TabsDrawerProps) {
  if (!open) return null;

  const sleepingCount = tabs.filter((t) => t.hibernated).length;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Открытые вкладки"
        className="animate-sheet-up relative flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border-neon)] bg-[var(--bg-surface)] text-slate-100 shadow-2xl sm:max-w-2xl sm:rounded-3xl"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="cyber-headline text-lg font-semibold text-white">
              Вкладки <span className="font-mono text-sm font-normal tabular-nums text-slate-400">({tabs.length})</span>
            </h2>
            {sleepingCount > 0 && (
              <p className="text-xs text-[var(--accent-primary)]">Выгружено из ОЗУ: {sleepingCount}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {tabs.length > 1 && (
              <button
                type="button"
                onClick={onFreeRam}
                className="min-h-[38px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-slate-200 whitespace-nowrap hover:border-[var(--border-neon)]"
              >
                Усыпить фон
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть список вкладок"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId;
              const isNew = tab.url === NEWTAB_URL;
              const isAdTest = tab.url === ADTEST_URL;
              return (
                <div
                  key={tab.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    active
                      ? 'border-[var(--border-neon)] bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-slate-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab(tab.id);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                      {tab.incognito ? (
                        <EyeOff className="h-4 w-4 text-[var(--accent-secondary)]" />
                      ) : isAdTest ? (
                        <ShieldCheck className="h-4 w-4" />
                      ) : (
                        <Globe className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white">
                        {tab.title || (isNew ? 'Новая вкладка' : extractHost(tab.url))}
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-400">
                        {tab.incognito ? 'Инкогнито · ' : ''}
                        {tab.hibernated ? 'Спит (ОЗУ свободно) · ' : ''}
                        {isNew ? 'Стартовая страница' : extractHost(tab.url)}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onCloseTab(tab.id)}
                    aria-label={`Закрыть вкладку ${tab.title}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 pb-safe">
          <button
            type="button"
            onClick={() => {
              onNewTab(false);
              onClose();
            }}
            className="neon-accent-bg flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Новая вкладка</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNewTab(true);
              onClose();
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-sm font-semibold text-white whitespace-nowrap hover:border-[var(--border-neon)]"
          >
            <EyeOff className="h-4 w-4 text-[var(--accent-secondary)]" />
            <span>Инкогнито</span>
          </button>
        </div>
      </div>
    </div>
  );
}
