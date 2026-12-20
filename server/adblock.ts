import * as cheerio from 'cheerio';

export type FilterCategory = 'ads' | 'trackers' | 'popups' | 'miners' | 'cookies';
export type ProtectionLevel = 'basic' | 'strict' | 'max';

export interface BlockedEntry {
  id: string;
  target: string;
  category: FilterCategory;
  reason: string;
  savedKb: number;
}

export interface AdBlockOptions {
  enabled: boolean;
  level: ProtectionLevel;
  categories: Record<FilterCategory, boolean>;
  customRules: string[];
  readerTheme: 'cyber' | 'original';
  blockImages?: boolean;
}

export interface ReaderContent {
  title: string;
  byline: string;
  readingMinutes: number;
  blocks: Array<{type: 'heading' | 'paragraph' | 'quote' | 'list'; text: string; items?: string[]}>;
}

export interface ProcessedPage {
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

const AD_DOMAINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.',
  'googletagservices.com',
  'pagead2.googlesyndication.com',
  'adnxs.com',
  'adsrvr.org',
  'rubiconproject.com',
  'pubmatic.com',
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'mgid.com',
  'teads.tv',
  'an.yandex.ru',
  'yabs.yandex.ru',
  'ads.yandex.ru',
  'adfox.ru',
  'ad.mail.ru',
  'top-fwz1.mail.ru',
  'target.my.com',
  'relap.io',
  'smi2.ru',
  'lentainform.com',
  'marketgid.com',
  'exoclick.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'amazon-adsystem.com',
  'media.net',
  'openx.net',
  'bidswitch.net',
  'casalemedia.com',
  'moatads.com',
  'adcolony.com',
  'unityads.unity3d.com',
  'applovin.com',
  'vungle.com',
  'chartboost.com',
  'adriver.ru',
  'betweendigital.com',
  'hybrid.ai',
];

const TRACKER_DOMAINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'analytics.google.com',
  'mc.yandex.ru',
  'metrika.yandex.ru',
  'connect.facebook.net',
  'pixel.facebook.com',
  'bat.bing.com',
  'analytics.tiktok.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'clarity.ms',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'fullstory.com',
  'mouseflow.com',
  'crazyegg.com',
  'newrelic.com',
  'nr-data.net',
  'sentry.io',
  'counter.yadro.ru',
  'openstat.net',
  'rambler.ru/top100',
  'tns-counter.ru',
  'liveinternet.ru',
  'statcounter.com',
  'pixel.wp.com',
  'analytics.twitter.com',
  'ads-twitter.com',
  'px.ads.linkedin.com',
  'snap.licdn.com',
  'chartbeat.com',
  'krxd.net',
  'bluekai.com',
  'demdex.net',
  'omtrdc.net',
];

const MINER_DOMAINS = [
  'coinhive.com',
  'coin-hive.com',
  'cryptoloot.pro',
  'crypto-loot.com',
  'jsecoin.com',
  'minero.cc',
  'webminepool.com',
  'deepminer.net',
  'authedmine.com',
  'monerominer.rocks',
];

const POPUP_KEYWORDS = ['popunder', 'popup-ad', 'interstitial-ad', 'onclick-pop', 'popads', 'popcash', 'push-subscribe'];

const AD_SELECTORS = [
  '.adsbygoogle',
  'ins.adsbygoogle',
  '[id^="div-gpt-ad"]',
  '[id^="yandex_rtb"]',
  '[class*="yandex-rtb"]',
  '[class*="adfox"]',
  '[data-ad-slot]',
  '[data-ad-client]',
  '[data-google-query-id]',
  '[data-testid="ad"]',
  '.ad-banner',
  '.ad-container',
  '.ad-wrapper',
  '.ad-slot',
  '.ad-box',
  '.advert-block',
  '.advertisement',
  '.sponsored-content',
  '.taboola-widget',
  '.outbrain-widget',
  '[id*="taboola"]',
  '[id*="outbrain"]',
  '[class*="promo-banner-ad"]',
];

const COOKIE_SELECTORS = [
  '#cookie-banner',
  '.cookie-banner',
  '.cookie-consent',
  '.cookie-notice',
  '#onetrust-consent-sdk',
  '.cc-window',
  '#CybotCookiebotDialog',
  '.fc-consent-root',
  '[id*="cookie-notice"]',
  '[class*="cookie-modal"]',
  '[aria-label*="cookie" i][role="dialog"]',
];

const POPUP_SELECTORS = [
  '.popup-overlay',
  '.interstitial-overlay',
  '.newsletter-popup',
  '.subscribe-modal',
  '[class*="popunder"]',
  '[class*="exit-intent"]',
];

function matchesList(value: string, list: string[]): string | null {
  const lower = value.toLowerCase();
  for (const item of list) {
    if (lower.includes(item)) return item;
  }
  return null;
}

function safeResolveUrl(raw: string, base: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('#')) return trimmed || null;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return null;
  try {
    const resolved = new URL(trimmed, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

function domainOf(raw: string, base: string): string {
  try {
    return new URL(raw, base).hostname;
  } catch {
    return raw.slice(0, 60);
  }
}

function extractReaderContent($: cheerio.CheerioAPI, fallbackTitle: string): ReaderContent {
  const blocks: ReaderContent['blocks'] = [];
  const root =
    $('article').first().length > 0
      ? $('article').first()
      : $('main').first().length > 0
        ? $('main').first()
        : $('[role="main"]').first().length > 0
          ? $('[role="main"]').first()
          : $('body');

  root.find('h1, h2, h3, p, blockquote, ul, ol').each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    const $el = $(el);
    if ($el.closest('nav, footer, header, aside, form, script, style, noscript').length > 0) {
      return;
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text.length >= 3 && text.length <= 260) {
        blocks.push({type: 'heading', text});
      }
    } else if (tag === 'p') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text.length >= 25) {
        blocks.push({type: 'paragraph', text});
      }
    } else if (tag === 'blockquote') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text.length >= 10) {
        blocks.push({type: 'quote', text});
      }
    } else if (tag === 'ul' || tag === 'ol') {
      if ($el.parents('ul, ol').length > 0) return;
      const items: string[] = [];
      $el.find('li').each((__, li) => {
        const t = $(li).text().replace(/\s+/g, ' ').trim();
        if (t.length >= 4 && t.length <= 320) items.push(t);
      });
      if (items.length > 0 && items.length <= 25) {
        blocks.push({type: 'list', text: '', items});
      }
    }
  });

  const wordCount = blocks.reduce((acc, b) => {
    const str = b.type === 'list' ? (b.items || []).join(' ') : b.text;
    return acc + str.split(/\s+/).filter(Boolean).length;
  }, 0);

  const byline =
    $('meta[name="author"]').attr('content')?.trim() ||
    $('[rel="author"]').first().text().trim() ||
    $('time').first().text().trim() ||
    '';

  return {
    title: fallbackTitle,
    byline: byline.slice(0, 80),
    readingMinutes: Math.max(1, Math.round(wordCount / 200)),
    blocks: blocks.slice(0, 120),
  };
}

export function processHtmlWithAdBlock(
  rawHtml: string,
  finalUrl: string,
  options: AdBlockOptions,
): ProcessedPage {
  const $ = cheerio.load(rawHtml);
  const blocked: BlockedEntry[] = [];
  let seq = 0;

  const customPatterns = options.customRules
    .map((r) => r.trim().toLowerCase())
    .filter((r) => r.length >= 3 && r.length <= 120);

  const pushBlocked = (target: string, category: FilterCategory, reason: string, savedKb: number) => {
    seq += 1;
    blocked.push({
      id: `blk-${seq}`,
      target: target.slice(0, 96),
      category,
      reason,
      savedKb,
    });
  };

  const title = $('title').first().text().replace(/\s+/g, ' ').trim() || new URL(finalUrl).hostname;
  const description = $('meta[name="description"]').attr('content')?.trim() || '';
  const rawFavicon =
    $('link[rel="icon"]').attr('href') ||
    $('link[rel="shortcut icon"]').attr('href') ||
    $('link[rel="apple-touch-icon"]').attr('href') ||
    '';
  const favicon = safeResolveUrl(rawFavicon, finalUrl) || '';

  // Remove dangerous meta refresh and CSP meta tags that conflict with local preview
  $('meta[http-equiv="refresh"], meta[http-equiv="Content-Security-Policy"]').remove();

  // Inspect and strip scripts (also always strip scripts from untrusted third-party HTML for safety)
  $('script').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || '';
    const inline = ($el.html() || '').toLowerCase();
    const combined = `${src} ${inline}`.toLowerCase();

    if (options.enabled) {
      const minerHit = options.categories.miners ? matchesList(combined, MINER_DOMAINS) : null;
      if (minerHit) {
        pushBlocked(src ? domainOf(src, finalUrl) : minerHit, 'miners', 'Блокировка криптомайнера', 64);
      } else if (options.categories.ads) {
        const adHit = matchesList(combined, AD_DOMAINS);
        if (adHit) {
          pushBlocked(src ? domainOf(src, finalUrl) : adHit, 'ads', 'Рекламный скрипт', 48);
        } else if (options.categories.trackers) {
          const trackerHit = matchesList(combined, TRACKER_DOMAINS);
          if (trackerHit) {
            pushBlocked(src ? domainOf(src, finalUrl) : trackerHit, 'trackers', 'Скрипт аналитики и трекинга', 28);
          } else if (options.categories.popups && matchesList(combined, POPUP_KEYWORDS)) {
            pushBlocked(src ? domainOf(src, finalUrl) : 'popup-script', 'popups', 'Скрипт всплывающего окна', 22);
          } else {
            const customHit = customPatterns.find((p) => combined.includes(p));
            if (customHit) {
              pushBlocked(src ? domainOf(src, finalUrl) : customHit, 'ads', 'Пользовательское правило', 30);
            }
          }
        }
      }
    }
    $el.remove();
  });

  // Remove ad / tracker iframes
  $('iframe').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || '';
    const width = Number($el.attr('width') || '999');
    const height = Number($el.attr('height') || '999');

    if (options.enabled) {
      const adHit = options.categories.ads ? matchesList(src, AD_DOMAINS) : null;
      const trackerHit = options.categories.trackers ? matchesList(src, TRACKER_DOMAINS) : null;
      const customHit = customPatterns.find((p) => src.toLowerCase().includes(p));
      if (adHit || customHit) {
        pushBlocked(domainOf(src || 'iframe', finalUrl), 'ads', 'Рекламный фрейм', 85);
        $el.remove();
        return;
      }
      if (trackerHit || (options.categories.trackers && (width <= 2 || height <= 2))) {
        pushBlocked(domainOf(src || 'tracking-frame', finalUrl), 'trackers', 'Скрытый трекер-фрейм', 18);
        $el.remove();
        return;
      }
      if (options.level === 'max' && src && domainOf(src, finalUrl) !== new URL(finalUrl).hostname) {
        pushBlocked(domainOf(src, finalUrl), 'trackers', 'Сторонний фрейм (макс. защита)', 40);
        $el.remove();
        return;
      }
    }
    const resolved = safeResolveUrl(src, finalUrl);
    if (resolved) $el.attr('src', resolved);
    else $el.remove();
  });

  // Low-RAM image saver mode
  if (options.blockImages) {
    $('picture source, video, audio').remove();
  }

  // Remove tracking pixels & rewrite image URLs
  $('img').each((_, el) => {
    const $el = $(el);
    const rawSrc = $el.attr('src') || $el.attr('data-src') || $el.attr('data-lazy-src') || '';
    const width = Number($el.attr('width') || '99');
    const height = Number($el.attr('height') || '99');

    if (options.blockImages) {
      pushBlocked(domainOf(rawSrc || 'image', finalUrl), 'ads', 'Скрыто изображение (экономия ОЗУ)', 65);
      $el.remove();
      return;
    }

    if (options.enabled && rawSrc) {
      const adHit = options.categories.ads ? matchesList(rawSrc, AD_DOMAINS) : null;
      const trackerHit = options.categories.trackers ? matchesList(rawSrc, TRACKER_DOMAINS) : null;
      const customHit = customPatterns.find((p) => rawSrc.toLowerCase().includes(p));
      if (adHit || customHit) {
        pushBlocked(domainOf(rawSrc, finalUrl), 'ads', 'Рекламный баннер', 56);
        $el.remove();
        return;
      }
      if (trackerHit || (options.categories.trackers && width <= 1 && height <= 1)) {
        pushBlocked(domainOf(rawSrc, finalUrl), 'trackers', 'Пиксель отслеживания', 10);
        $el.remove();
        return;
      }
    }

    const resolved = safeResolveUrl(rawSrc, finalUrl);
    if (resolved) {
      $el.attr('src', resolved);
      $el.attr('referrerpolicy', 'no-referrer');
      $el.attr('loading', 'lazy');
      $el.removeAttr('srcset');
      $el.removeAttr('data-src');
    } else if (!rawSrc.startsWith('data:image/')) {
      $el.remove();
    }
  });

  // Cosmetic DOM filtering
  if (options.enabled) {
    if (options.categories.ads) {
      for (const selector of AD_SELECTORS) {
        $(selector).each((_, el) => {
          pushBlocked(selector, 'ads', 'Рекламный блок в разметке', 34);
          $(el).remove();
        });
      }
    }
    if (options.categories.cookies && options.level !== 'basic') {
      for (const selector of COOKIE_SELECTORS) {
        $(selector).each((_, el) => {
          pushBlocked(selector, 'cookies', 'Баннер согласия на куки', 16);
          $(el).remove();
        });
      }
    }
    if (options.categories.popups) {
      for (const selector of POPUP_SELECTORS) {
        $(selector).each((_, el) => {
          pushBlocked(selector, 'popups', 'Всплывающее окно', 26);
          $(el).remove();
        });
      }
    }
    if (customPatterns.length > 0) {
      $('[class], [id]').each((_, el) => {
        const $el = $(el);
        const id = ($el.attr('id') || '').toLowerCase();
        const cls = ($el.attr('class') || '').toLowerCase();
        const match = customPatterns.find((p) => id.includes(p) || cls.includes(p));
        if (match && $el.prop('tagName')?.toLowerCase() !== 'body' && $el.prop('tagName')?.toLowerCase() !== 'html') {
          pushBlocked(`rule:${match}`, 'ads', 'Пользовательский фильтр', 24);
          $el.remove();
        }
      });
    }
  }

  // Extract reader mode BEFORE stripping layout styling
  const reader = extractReaderContent($, title);

  // Rewrite stylesheets and links; block ad stylesheet/prefetch links
  $('link').each((_, el) => {
    const $el = $(el);
    const rel = ($el.attr('rel') || '').toLowerCase();
    const href = $el.attr('href') || '';
    if (rel.includes('preload') || rel.includes('preconnect') || rel.includes('dns-prefetch')) {
      if (options.enabled && options.categories.trackers && matchesList(href, [...AD_DOMAINS, ...TRACKER_DOMAINS])) {
        pushBlocked(domainOf(href, finalUrl), 'trackers', 'Предзагрузка трекера', 12);
      }
      $el.remove();
      return;
    }
    if (rel.includes('stylesheet')) {
      const resolved = safeResolveUrl(href, finalUrl);
      if (resolved) $el.attr('href', resolved);
      else $el.remove();
    } else {
      $el.remove();
    }
  });

  // Rewrite anchors and strip unsafe inline attributes
  $('a').each((_, el) => {
    const $el = $(el);
    const href = $el.attr('href') || '';
    if (href.startsWith('#')) return;
    const resolved = safeResolveUrl(href, finalUrl);
    if (resolved) {
      $el.attr('href', resolved);
    } else {
      $el.removeAttr('href');
    }
  });

  // Remove legacy plugin embeds
  $('object, embed, applet').remove();

  // Strip all inline event handlers and javascript: attributes
  $('*').each((_, el) => {
    const attribs = el.type === 'tag' ? el.attribs : undefined;
    if (!attribs) return;
    for (const key of Object.keys(attribs)) {
      const lowerKey = key.toLowerCase();
      if (lowerKey.startsWith('on')) {
        $(el).removeAttr(key);
      }
      if ((lowerKey === 'href' || lowerKey === 'src' || lowerKey === 'action') && /^\s*(javascript|vbscript):/i.test(attribs[key] || '')) {
        $(el).removeAttr(key);
      }
    }
  });

  // Inject clean cyberpunk reading theme when enabled
  const cyberStyle =
    options.readerTheme === 'cyber'
      ? `<style data-voltnet-theme>
          :root { color-scheme: dark; }
          html, body {
            background: #080b12 !important;
            color: #e6ecf8 !important;
            font-family: 'IBM Plex Sans', system-ui, -apple-system, sans-serif !important;
            line-height: 1.65 !important;
            margin: 0 !important;
            padding: 16px !important;
            overflow-x: hidden !important;
          }
          body * {
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          article, main, .content, #content, #mw-content-text {
            background: transparent !important;
            color: #e6ecf8 !important;
          }
          div, section, aside, header, footer, table, tr, td, th, ul, ol, li, p, span, nav {
            background-color: transparent !important;
            border-color: rgba(0, 240, 255, 0.14) !important;
            color: inherit !important;
          }
          h1, h2, h3, h4 {
            color: #f8fbff !important;
            font-family: 'Exo 2', system-ui, sans-serif !important;
            letter-spacing: -0.01em !important;
          }
          a { color: #00f0ff !important; text-decoration: none !important; }
          a:hover { text-decoration: underline !important; }
          img { max-width: 100% !important; height: auto !important; border-radius: 10px; }
          pre, code {
            background: #0f1624 !important;
            color: #a5f3fc !important;
            border-radius: 6px;
            padding: 2px 5px;
          }
          table { display: block; overflow-x: auto; border-collapse: collapse; }
          th, td { border: 1px solid rgba(148, 163, 184, 0.2) !important; padding: 6px 10px !important; }
        </style>`
      : `<style data-voltnet-theme>
          html, body { max-width: 100vw; overflow-x: hidden; }
          img { max-width: 100%; height: auto; }
        </style>`;

  if ($('head').length === 0) {
    $('html').prepend('<head></head>');
  }
  const safeBaseHref = finalUrl
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  $('head').append(`<base href="${safeBaseHref}" target="_self" />${cyberStyle}`);

  const savedKb = blocked.reduce((sum, item) => sum + item.savedKb, 0);
  const savedMs = Math.min(4800, blocked.length * 95);

  return {
    title,
    description,
    favicon,
    finalUrl,
    html: $.html(),
    blocked,
    savedKb,
    savedMs,
    isHttps: finalUrl.startsWith('https://'),
    reader,
  };
}
