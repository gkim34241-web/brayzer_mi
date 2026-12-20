import {useState, type FormEvent} from 'react';
import {Plus, ShieldCheck, ShieldOff, Trash2, X} from 'lucide-react';
import type {AdBlockSettings, BlockedEntry, FilterCategory, ProtectionLevel} from '../types';
import {CATEGORY_LABELS, formatSavedData, formatSavedTime} from '../data/presets';

interface AdBlockSheetProps {
  open: boolean;
  host: string;
  isInternalPage: boolean;
  shieldActiveForHost: boolean;
  settings: AdBlockSettings;
  blocked: BlockedEntry[];
  savedKb: number;
  savedMs: number;
  onClose: () => void;
  onToggleGlobal: () => void;
  onToggleHost: () => void;
  onSetLevel: (level: ProtectionLevel) => void;
  onToggleCategory: (category: FilterCategory) => void;
  onAddCustomRule: (rule: string) => void;
  onRemoveCustomRule: (rule: string) => void;
  onToggleBlockImages: () => void;
}

const LEVELS: Array<{id: ProtectionLevel; label: string; hint: string}> = [
  {id: 'basic', label: 'Базовый', hint: 'Реклама и майнеры'},
  {id: 'strict', label: 'Строгий', hint: 'Плюс трекеры и куки'},
  {id: 'max', label: 'Максимум', hint: 'И сторонние фреймы'},
];

const CATEGORIES: FilterCategory[] = ['ads', 'trackers', 'popups', 'miners', 'cookies'];

export function AdBlockSheet({
  open,
  host,
  isInternalPage,
  shieldActiveForHost,
  settings,
  blocked,
  savedKb,
  savedMs,
  onClose,
  onToggleGlobal,
  onToggleHost,
  onSetLevel,
  onToggleCategory,
  onAddCustomRule,
  onRemoveCustomRule,
  onToggleBlockImages,
}: AdBlockSheetProps) {
  const [newRule, setNewRule] = useState('');
  const [view, setView] = useState<'controls' | 'log' | 'rules'>('controls');

  if (!open) return null;

  const handleRuleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newRule.trim().toLowerCase();
    if (trimmed.length < 3) return;
    onAddCustomRule(trimmed);
    setNewRule('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:justify-end sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Блокировщик рекламы VoltNet"
        className="animate-sheet-up relative flex max-h-[86vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border-neon)] bg-[var(--bg-surface)] text-slate-100 shadow-2xl sm:h-[calc(100vh-2rem)] sm:max-h-[760px] sm:max-w-[400px] sm:rounded-3xl"
      >
        {/* Mobile grab handle */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-700 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {shieldActiveForHost ? (
                <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
              ) : (
                <ShieldOff className="h-5 w-5 shrink-0 text-amber-400" />
              )}
              <h2 className="cyber-headline truncate text-lg font-semibold text-white">Защита щита</h2>
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-slate-400">{host}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть панель щита"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary row */}
        <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
          <div className="px-4 py-3 text-center">
            <div className="font-mono text-lg font-semibold tabular-nums text-[var(--accent-primary)]">
              {blocked.length}
            </div>
            <div className="text-[11px] text-slate-400">Блоков</div>
          </div>
          <div className="px-4 py-3 text-center">
            <div className="font-mono text-lg font-semibold tabular-nums text-white">
              {formatSavedData(savedKb)}
            </div>
            <div className="text-[11px] text-slate-400">Трафик</div>
          </div>
          <div className="px-4 py-3 text-center">
            <div className="font-mono text-lg font-semibold tabular-nums text-[var(--accent-secondary)]">
              {formatSavedTime(savedMs)}
            </div>
            <div className="text-[11px] text-slate-400">Время</div>
          </div>
        </div>

        {/* Segmented tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1">
            {(
              [
                ['controls', 'Фильтры'],
                ['log', `Журнал (${blocked.length})`],
                ['rules', `Правила (${settings.customRules.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  view === id
                    ? 'bg-[var(--bg-elevated)] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {view === 'controls' && (
            <div className="space-y-5">
              {/* Primary toggles */}
              <div className="space-y-2.5">
                {!isInternalPage && (
                  <button
                    type="button"
                    onClick={onToggleHost}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-left transition-colors hover:border-[var(--border-neon)]"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">Защита для этого сайта</div>
                      <div className="text-xs text-slate-400">
                        {shieldActiveForHost ? 'Активна на текущей странице' : 'Отключена для домена'}
                      </div>
                    </div>
                    <span
                      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                        shieldActiveForHost ? 'bg-[var(--accent-primary)]' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`absolute top-1 h-5 w-5 rounded-full bg-[#07090f] transition-transform ${
                          shieldActiveForHost ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleGlobal}
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-left transition-colors hover:border-[var(--border-neon)]"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">Глобальный блокировщик</div>
                    <div className="text-xs text-slate-400">
                      {settings.enabled ? 'Работает во всех вкладках' : 'Приостановлен'}
                    </div>
                  </div>
                  <span
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      settings.enabled ? 'bg-[var(--accent-primary)]' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-[#07090f] transition-transform ${
                        settings.enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* Protection level */}
              <div>
                <div className="mb-2 text-xs font-medium text-slate-400">Уровень фильтрации</div>
                <div className="grid grid-cols-3 gap-2">
                  {LEVELS.map((lvl) => {
                    const active = settings.level === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => onSetLevel(lvl.id)}
                        className={`min-h-[56px] rounded-xl border px-2 py-2 text-center transition-colors ${
                          active
                            ? 'border-[var(--border-neon)] bg-[var(--accent-primary)]/12 text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="text-xs font-semibold whitespace-nowrap">{lvl.label}</div>
                        <div className="mt-0.5 text-[10px] leading-tight opacity-75">{lvl.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category filters */}
              <div>
                <div className="mb-2 text-xs font-medium text-slate-400">Категории блокировки</div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
                  {CATEGORIES.map((cat) => {
                    const on = settings.categories[cat];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => onToggleCategory(cat)}
                        className="flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                      >
                        <span className="text-sm text-slate-200">{CATEGORY_LABELS[cat]}</span>
                        <span
                          className={`text-xs font-semibold ${
                            on ? 'text-[var(--accent-primary)]' : 'text-slate-500'
                          }`}
                        >
                          {on ? 'Вкл' : 'Выкл'}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={onToggleBlockImages}
                    className="flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                  >
                    <span className="text-sm text-slate-200">Скрывать картинки (ОЗУ)</span>
                    <span
                      className={`text-xs font-semibold ${
                        settings.blockImages ? 'text-[var(--accent-secondary)]' : 'text-slate-500'
                      }`}
                    >
                      {settings.blockImages ? 'Вкл' : 'Выкл'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {view === 'log' && (
            <div className="space-y-2">
              {blocked.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-6 text-center text-sm text-slate-400">
                  На этой странице пока нет заблокированных элементов.
                </div>
              ) : (
                blocked.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs text-white">{entry.target}</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
                        −{entry.savedKb} КБ
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {CATEGORY_LABELS[entry.category]} · {entry.reason}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {view === 'rules' && (
            <div className="space-y-4">
              <form onSubmit={handleRuleSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  placeholder="Домен или слово, например ads.site"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm text-white placeholder:text-slate-500 focus:border-[var(--border-neon)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="neon-accent-bg flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                  aria-label="Добавить правило фильтрации"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </form>
              <p className="text-xs leading-relaxed text-slate-400">
                Любой скрипт, баннер или блок с совпадающим именем домена или класса будет удалён при загрузке страницы.
              </p>

              {settings.customRules.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-5 text-center text-xs text-slate-500">
                  Пользовательских правил пока нет.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
                  {settings.customRules.map((rule) => (
                    <div key={rule} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <span className="truncate font-mono text-xs text-slate-200">{rule}</span>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomRule(rule)}
                        aria-label={`Удалить правило ${rule}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white/5 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
