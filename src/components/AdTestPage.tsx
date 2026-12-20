import {useState} from 'react';
import {AlertTriangle, Ban, ShieldCheck, ShieldOff, X} from 'lucide-react';
import type {AdBlockSettings, FilterCategory} from '../types';

interface AdTestPageProps {
  shieldActiveForHost: boolean;
  settings: AdBlockSettings;
  onToggleHostShield: () => void;
  onOpenShield: () => void;
}

const NEWS_HERO = '/src/assets/images/cyber_news_hero_1797760571756.jpg';

export function AdTestPage({
  shieldActiveForHost,
  settings,
  onToggleHostShield,
  onOpenShield,
}: AdTestPageProps) {
  const [popupDismissed, setPopupDismissed] = useState(false);
  const [cookieDismissed, setCookieDismissed] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);

  const isCategoryBlocked = (cat: FilterCategory) => {
    if (!shieldActiveForHost) return false;
    if (cat === 'cookies' && settings.level === 'basic') return false;
    return settings.categories[cat];
  };

  const adsBlocked = isCategoryBlocked('ads');
  const trackersBlocked = isCategoryBlocked('trackers');
  const popupsBlocked = isCategoryBlocked('popups');
  const minersBlocked = isCategoryBlocked('miners');
  const cookiesBlocked = isCategoryBlocked('cookies');

  const activeBlockedCount =
    (adsBlocked ? 3 : 0) +
    (trackersBlocked ? 3 : 0) +
    (popupsBlocked ? 1 : 0) +
    (minersBlocked ? 1 : 0) +
    (cookiesBlocked ? 1 : 0);

  return (
    <div className="relative min-h-full bg-[var(--bg-canvas)] text-slate-100 animate-cyber-in">
      {/* Control strip */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 text-sm">
            {shieldActiveForHost ? (
              <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
            ) : (
              <ShieldOff className="h-5 w-5 shrink-0 text-amber-400" />
            )}
            <span className="font-medium text-white">
              {shieldActiveForHost
                ? `Защита активна: заблокировано ${activeBlockedCount} из 9 элементов`
                : 'Защита выключена: показаны рекламные блоки и трекеры'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPopupDismissed(false);
                setCookieDismissed(false);
                onToggleHostShield();
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-neon)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-white/10"
            >
              {shieldActiveForHost ? 'Выключить щит' : 'Включить щит'}
            </button>
            <button
              type="button"
              onClick={onOpenShield}
              className="flex min-h-[40px] items-center rounded-xl border border-[var(--border-subtle)] px-3.5 text-xs font-medium text-slate-300 whitespace-nowrap transition-colors hover:border-[var(--border-neon)] hover:text-white"
            >
              Журнал
            </button>
          </div>
        </div>
      </div>

      <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {/* Top Ad Banner */}
        {!adsBlocked ? (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
              <span>Рекламный баннер · pagead2.googlesyndication.com</span>
              <Ban className="h-4 w-4" />
            </div>
            <div className="mt-1.5 text-base font-semibold text-white">
              Срочно! Скидка 90% на супер-чип памяти — акция заканчивается через 5 минут
            </div>
          </div>
        ) : null}

        <header>
          <div className="text-xs text-slate-400">Технологии · 19 декабря 2026 · 4 мин чтения</div>
          <h1 className="cyber-headline mt-2 text-2xl font-bold leading-tight text-white sm:text-4xl">
            Как оптические чипы ускоряют мобильный интернет
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-300">
            Разбираем, почему современные браузеры тратят до половины заряда аккумулятора на рекламные скрипты и как встроенная фильтрация возвращает скорость.
          </p>
        </header>

        {/* Hero image */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {!heroFailed ? (
            <img
              src={NEWS_HERO}
              alt="Оптоволоконные кабели и микрочип с циановой подсветкой"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="aspect-video w-full object-cover"
            />
          ) : (
            <div className="neon-grid-bg flex aspect-video w-full items-center justify-center bg-gradient-to-br from-[#0b1729] to-[#170c22] text-sm text-slate-400">
              Иллюстрация к статье
            </div>
          )}
        </div>

        {/* Article prose */}
        <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-200">
          <p>
            За последние пять лет средний вес обычной новостной страницы вырос почти в три раза. Основную долю этого объёма занимает не текст и даже не фотографии, а десятки сторонних рекламных сетей, счётчиков поведения и всплывающих виджетов.
          </p>

          {/* In-article Ad Teaser */}
          {!adsBlocked ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4">
              <div className="text-xs text-rose-300">Тизерная сеть · an.yandex.ru</div>
              <div className="mt-1 font-semibold text-white">
                Врачи в шоке: один стакан неоновой воды перед сном...
              </div>
              <div className="mt-1 text-xs text-rose-200/80">Партнёрский материал · 184 КБ загружено</div>
            </div>
          ) : null}

          <h2 className="cyber-headline pt-2 text-xl font-semibold text-white">
            Почему фильтрация на уровне сети эффективнее
          </h2>
          <p>
            Когда блокировщик удаляет рекламные домены и скрытые пиксели ещё до начала отрисовки страницы, смартфон не тратит память, процессор и мобильный трафик на загрузку ненужного кода. Страницы открываются ощутимо плавнее даже при слабом сигнале.
          </p>

          {/* Trackers / Miner notice when shield is OFF */}
          {(!trackersBlocked || !minersBlocked) && (
            <div className="rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4 text-sm text-orange-100">
              <div className="flex items-center gap-2 font-semibold text-orange-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Обнаружены скрытые скрипты</span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-orange-100/90">
                {!trackersBlocked && (
                  <>
                    <li>· mc.yandex.ru/metrika — запись действий пользователя</li>
                    <li>· pixel.facebook.com/tr — пиксель отслеживания 1×1</li>
                    <li>· google-analytics.com/gtag.js — межсайтовый трекер</li>
                  </>
                )}
                {!minersBlocked && <li>· coinhive.com/lib/miner.js — фоновый майнер загружает CPU</li>}
              </ul>
            </div>
          )}

          <p>
            Включите щит VoltNet и сравните чистоту страницы: исчезают не только навязчивые баннеры и тизеры, но и всплывающие окна подписки, баннеры согласия на куки и фоновые скрипты аналитики.
          </p>
        </div>

        {/* Bottom Sponsored Recommendations Widget */}
        {!adsBlocked ? (
          <div className="mt-8 rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-4">
            <div className="text-xs text-fuchsia-300">Рекомендации партнёров · taboola.com</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-black/30 p-3 text-sm text-white">
                Как заработать на нейрочипах за 3 дня без вложений
              </div>
              <div className="rounded-xl bg-black/30 p-3 text-sm text-white">
                Лучший кредит для покупки кибер-имплантов в 2026
              </div>
            </div>
          </div>
        ) : null}
      </article>

      {/* Simulated Popup Interstitial */}
      {!popupsBlocked && !popupDismissed && (
        <div className="fixed inset-x-4 bottom-24 z-30 mx-auto max-w-md rounded-2xl border border-rose-500/60 bg-[#180a16] p-5 shadow-2xl lg:bottom-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-rose-300">Всплывающее окно · popads.net</div>
              <h3 className="mt-1 text-base font-semibold text-white">
                Подпишитесь на уведомления и выиграйте дрон!
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setPopupDismissed(true)}
              aria-label="Закрыть всплывающее окно"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-rose-100/80">
            При выключенном блокировщике сайты часто показывают такие окна поверх статьи.
          </p>
        </div>
      )}

      {/* Simulated Cookie Consent Banner */}
      {!cookiesBlocked && !cookieDismissed && (
        <div className="mx-auto mb-6 max-w-3xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-600/50 bg-[var(--bg-elevated)] p-4">
            <p className="text-xs text-slate-300">
              Этот тестовый сайт использует 48 рекламных файлов cookie для персонализации предложений.
            </p>
            <button
              type="button"
              onClick={() => setCookieDismissed(true)}
              className="min-h-[40px] rounded-xl bg-white/10 px-3.5 text-xs font-medium text-white hover:bg-white/20"
            >
              Принять все
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
