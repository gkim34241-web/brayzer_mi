import type {LoadedPage, SearchEngineId, SearchResult, SearchState} from '../types';
import {getSearchEngineMeta} from '../data/presets';

function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  try {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  } catch {
    return raw.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }
}

export function isLikelyStandaloneMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  if (proto === 'capacitor:' || proto === 'file:' || proto === 'ionic:') return true;
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function resolveApiUrl(path: string, customApiBase: string): string {
  const base = customApiBase.trim().replace(/\/+$/, '');
  if (base && /^https?:\/\//i.test(base)) {
    return `${base}${path}`;
  }
  return path;
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {...init, signal: controller.signal});
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || !ct.includes('application/json')) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

async function searchWikipediaDirect(query: string): Promise<SearchResult[]> {
  const apiUrl =
    `https://ru.wikipedia.org/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(query)}&utf8=1&format=json&origin=*&srlimit=10`;
  const json = await fetchJsonWithTimeout<{
    query?: {search?: Array<{title: string; snippet?: string}>};
  }>(apiUrl);
  const items = json.query?.search || [];
  return items.map((item) => ({
    title: item.title,
    url: `https://ru.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
    snippet: stripHtmlTags(item.snippet || ''),
    domain: 'ru.wikipedia.org',
  }));
}

interface DdgTopic {
  FirstURL?: string;
  Text?: string;
  Topics?: DdgTopic[];
}

async function searchDuckDuckGoInstantDirect(query: string): Promise<SearchResult[]> {
  const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&no_html=1&kl=ru-ru`;
  const json = await fetchJsonWithTimeout<{
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    RelatedTopics?: DdgTopic[];
  }>(apiUrl);

  const results: SearchResult[] = [];
  if (json.AbstractURL && json.AbstractText) {
    let domain = json.AbstractURL;
    try {
      domain = new URL(json.AbstractURL).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    results.push({
      title: json.Heading || query,
      url: json.AbstractURL,
      snippet: json.AbstractText.slice(0, 240),
      domain,
    });
  }

  const pushTopic = (topic: DdgTopic) => {
    if (topic.FirstURL && topic.Text && results.length < 10) {
      let domain = topic.FirstURL;
      try {
        domain = new URL(topic.FirstURL).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }
      results.push({
        title: topic.Text.split(' - ')[0].slice(0, 120),
        url: topic.FirstURL,
        snippet: topic.Text.slice(0, 220),
        domain,
      });
    }
    if (Array.isArray(topic.Topics)) {
      topic.Topics.forEach(pushTopic);
    }
  };

  if (Array.isArray(json.RelatedTopics)) {
    json.RelatedTopics.forEach(pushTopic);
  }
  return results;
}

/**
 * Direct CORS-enabled search used automatically inside the standalone Android APK
 * (or when the optional proxy backend isn't reachable).
 */
export async function searchDirectClient(
  query: string,
  engine: SearchEngineId,
): Promise<SearchState> {
  const meta = getSearchEngineMeta(engine);
  const directUrl = meta.directUrl(query);

  // If user chose Yandex or Google without proxy, return direct open link immediately
  if (engine === 'yandex' || engine === 'google') {
    let wikiFallback: SearchResult[] = [];
    try {
      wikiFallback = await searchWikipediaDirect(query);
    } catch {
      // ignore optional fallback error
    }
    return {
      query,
      engine,
      results: wikiFallback,
      blockedAds: 0,
      directUrl,
      error:
        wikiFallback.length > 0
          ? undefined
          : `Нажмите кнопку ниже, чтобы открыть выдачу ${meta.label} напрямую.`,
    };
  }

  // Try selected engine directly via CORS-friendly JSON APIs
  try {
    if (engine === 'wikipedia') {
      const results = await searchWikipediaDirect(query);
      return {query, engine, results, blockedAds: 0, directUrl};
    }

    const [ddgSettled, wikiSettled] = await Promise.allSettled([
      searchDuckDuckGoInstantDirect(query),
      searchWikipediaDirect(query),
    ]);

    const merged: SearchResult[] = [];
    const seen = new Set<string>();
    const addUnique = (list: SearchResult[]) => {
      for (const item of list) {
        if (!seen.has(item.url) && merged.length < 12) {
          seen.add(item.url);
          merged.push(item);
        }
      }
    };

    if (ddgSettled.status === 'fulfilled') addUnique(ddgSettled.value);
    if (wikiSettled.status === 'fulfilled') addUnique(wikiSettled.value);

    if (merged.length > 0) {
      return {query, engine, results: merged, blockedAds: 0, directUrl};
    }

    return {
      query,
      engine,
      results: [],
      blockedAds: 0,
      directUrl,
      error: `Нажмите кнопку ниже, чтобы открыть полную выдачу ${meta.label}.`,
    };
  } catch {
    return {
      query,
      engine,
      results: [],
      blockedAds: 0,
      directUrl,
      error: `Сервер поиска недоступен напрямую. Откройте запрос в ${meta.label} по кнопке ниже.`,
    };
  }
}

/**
 * Direct CORS-enabled Wikipedia article loader for standalone Android APK mode.
 */
export async function fetchWikipediaPageDirect(url: string): Promise<LoadedPage | null> {
  try {
    const parsed = new URL(url);
    const match = parsed.hostname.match(/^([a-z-]+)\.wikipedia\.org$/i);
    if (!match || !parsed.pathname.startsWith('/wiki/')) return null;

    const lang = match[1].toLowerCase();
    const rawTitle = decodeURIComponent(parsed.pathname.slice('/wiki/'.length));
    const apiUrl =
      `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages` +
      `&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(rawTitle)}` +
      `&format=json&origin=*&pithumbsize=640`;

    const json = await fetchJsonWithTimeout<{
      query?: {
        pages?: Record<
          string,
          {title?: string; extract?: string; missing?: boolean; thumbnail?: {source?: string}}
        >;
      };
    }>(apiUrl);

    const pages = Object.values(json.query?.pages || {});
    const page = pages[0];
    if (!page || page.missing || !page.extract) return null;

    const title = page.title || rawTitle.replace(/_/g, ' ');
    const lines = page.extract
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    const blocks: LoadedPage['reader']['blocks'] = [];
    for (const line of lines.slice(0, 80)) {
      if (line.length <= 75 && !line.endsWith('.')) {
        blocks.push({type: 'heading', text: line});
      } else {
        blocks.push({type: 'paragraph', text: line});
      }
    }

    const words = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const escapedTitle = title
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const bodyHtml = blocks
      .map((b) => {
        const esc = b.text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        return b.type === 'heading' ? `<h2>${esc}</h2>` : `<p>${esc}</p>`;
      })
      .join('\n');

    const imgUrl = page.thumbnail?.source || '';
    const imgHtml = imgUrl
      ? `<img src="${imgUrl.replace(/"/g, '&quot;')}" alt="${escapedTitle}" referrerpolicy="no-referrer" style="max-width:100%;border-radius:12px;margin:12px 0;" />`
      : '';

    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
      body{background:#080b12;color:#e6ecf8;font-family:system-ui,-apple-system,sans-serif;line-height:1.65;margin:0;padding:18px;max-width:760px}
      h1,h2{color:#fff;font-family:system-ui,sans-serif}
      h2{margin-top:22px;color:#00f0ff;font-size:18px}
      p{margin:10px 0;font-size:15px}
    </style></head><body><h1>${escapedTitle}</h1>${imgHtml}${bodyHtml}</body></html>`;

    return {
      title,
      description: lines[0]?.slice(0, 160) || '',
      favicon: '',
      finalUrl: url,
      html,
      blocked: [],
      savedKb: 180,
      savedMs: 420,
      isHttps: true,
      reader: {
        title,
        byline: `${lang.toUpperCase()} Wikipedia`,
        readingMinutes: Math.max(1, Math.round(words / 200)),
        blocks,
      },
    };
  } catch {
    return null;
  }
}
