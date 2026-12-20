import type {LoadedPage, SearchEngineId, SearchResult, SearchState} from '../types';
import {getSearchEngineMeta} from '../data/presets';

interface CapacitorHttpPlugin {
  get: (opts: {
    url: string;
    headers?: Record<string, string>;
    responseType?: 'text' | 'json';
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<{status: number; data: unknown}>;
}

function getCapacitorHttp(): CapacitorHttpPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {CapacitorHttp?: CapacitorHttpPlugin};
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.CapacitorHttp || null;
}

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

async function smartGetText(url: string, headers?: Record<string, string>): Promise<string> {
  const capHttp = getCapacitorHttp();
  if (capHttp) {
    const resp = await capHttp.get({
      url,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7',
        ...headers,
      },
      responseType: 'text',
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    if (resp.status >= 400) throw new Error(`HTTP ${resp.status}`);
    return typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, {headers, signal: controller.signal});
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.text();
  } finally {
    window.clearTimeout(timer);
  }
}

async function smartGetJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const capHttp = getCapacitorHttp();
  if (capHttp) {
    const resp = await capHttp.get({
      url,
      headers: {Accept: 'application/json', ...headers},
      responseType: 'json',
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    if (resp.status >= 400) throw new Error(`HTTP ${resp.status}`);
    if (typeof resp.data === 'string') return JSON.parse(resp.data) as T;
    return resp.data as T;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(url, {headers, signal: controller.signal});
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function hostOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

async function searchMediaWikiDirect(
  host: 'ru.wikipedia.org' | 'ru.wiktionary.org',
  query: string,
): Promise<SearchResult[]> {
  const apiUrl =
    `https://${host}/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(query)}&utf8=1&format=json&origin=*&srlimit=10`;
  const json = await smartGetJson<{
    query?: {search?: Array<{title: string; snippet?: string}>};
  }>(apiUrl);
  return (json.query?.search || []).map((item) => ({
    title: item.title,
    url: `https://${host}/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
    snippet: stripHtmlTags(item.snippet || ''),
    domain: host,
  }));
}

async function searchGitHubDirect(query: string): Promise<SearchResult[]> {
  const apiUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=10`;
  const json = await smartGetJson<{
    items?: Array<{
      full_name: string;
      html_url: string;
      description?: string | null;
      stargazers_count?: number;
      language?: string | null;
    }>;
  }>(apiUrl, {Accept: 'application/vnd.github+json'});
  return (json.items || []).map((repo) => ({
    title: repo.full_name,
    url: repo.html_url,
    snippet: [repo.description || 'Без описания', repo.language, repo.stargazers_count ? `★ ${repo.stargazers_count}` : '']
      .filter(Boolean)
      .join(' · '),
    domain: 'github.com',
  }));
}

async function searchStackOverflowDirect(query: string): Promise<SearchResult[]> {
  const apiUrl =
    `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance` +
    `&q=${encodeURIComponent(query)}&site=ru.stackoverflow&pagesize=10`;
  const json = await smartGetJson<{
    items?: Array<{
      title: string;
      link: string;
      answer_count?: number;
      score?: number;
      tags?: string[];
    }>;
  }>(apiUrl);
  return (json.items || []).map((item) => ({
    title: stripHtmlTags(item.title),
    url: item.link,
    snippet: [
      `Ответов: ${item.answer_count ?? 0}`,
      `Рейтинг: ${item.score ?? 0}`,
      ...(item.tags || []).slice(0, 3),
    ].join(' · '),
    domain: 'ru.stackoverflow.com',
  }));
}

async function searchDuckDuckGoHtmlNative(
  query: string,
): Promise<{results: SearchResult[]; blockedAds: number}> {
  const html = await smartGetText(
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=ru-ru`,
  );
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const results: SearchResult[] = [];
  let blockedAds = 0;

  doc.querySelectorAll('.result').forEach((el) => {
    if (el.classList.contains('result--ad') || el.querySelector('.badge--ad')) {
      blockedAds += 1;
      return;
    }
    const link = el.querySelector('a.result__a');
    if (!link) return;
    const title = (link.textContent || '').replace(/\s+/g, ' ').trim();
    let href = link.getAttribute('href') || '';
    const snippet = (el.querySelector('.result__snippet')?.textContent || '').replace(/\s+/g, ' ').trim();

    if (href.includes('uddg=')) {
      try {
        const parsed = new URL(href.startsWith('//') ? `https:${href}` : href);
        const real = parsed.searchParams.get('uddg');
        if (real) href = real;
      } catch {
        // ignore
      }
    }
    if (!href.startsWith('http://') && !href.startsWith('https://')) return;
    if (title && results.length < 12) {
      results.push({title, url: href, snippet, domain: hostOf(href)});
    }
  });

  return {results, blockedAds};
}

async function searchDuckDuckGoInstantDirect(query: string): Promise<SearchResult[]> {
  const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&no_html=1&kl=ru-ru`;
  const json = await smartGetJson<{
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    RelatedTopics?: Array<{FirstURL?: string; Text?: string}>;
  }>(apiUrl);
  const out: SearchResult[] = [];
  if (json.AbstractURL && json.AbstractText) {
    out.push({
      title: json.Heading || query,
      url: json.AbstractURL,
      snippet: json.AbstractText.slice(0, 240),
      domain: hostOf(json.AbstractURL),
    });
  }
  for (const t of json.RelatedTopics || []) {
    if (t.FirstURL && t.Text && out.length < 10) {
      out.push({
        title: t.Text.split(' - ')[0].slice(0, 120),
        url: t.FirstURL,
        snippet: t.Text.slice(0, 220),
        domain: hostOf(t.FirstURL),
      });
    }
  }
  return out;
}

/**
 * Direct client-side search (uses native CapacitorHttp inside Android APK to bypass CORS).
 */
export async function searchDirectClient(
  query: string,
  engine: SearchEngineId,
): Promise<SearchState> {
  const meta = getSearchEngineMeta(engine);
  const directUrl = meta.directUrl(query);

  try {
    if (engine === 'wikipedia') {
      const results = await searchMediaWikiDirect('ru.wikipedia.org', query);
      return {query, engine, results, blockedAds: 0, directUrl};
    }

    if (engine === 'wiktionary') {
      const results = await searchMediaWikiDirect('ru.wiktionary.org', query);
      return {query, engine, results, blockedAds: 0, directUrl};
    }

    if (engine === 'github') {
      const results = await searchGitHubDirect(query);
      return {query, engine, results, blockedAds: 0, directUrl};
    }

    if (engine === 'stackoverflow') {
      const results = await searchStackOverflowDirect(query);
      return {query, engine, results, blockedAds: 0, directUrl};
    }

    // For DuckDuckGo, Yandex, Google: try native DuckDuckGo HTML (via CapacitorHttp on APK), then merge reliable CORS fallbacks
    let results: SearchResult[] = [];
    let blockedAds = 0;

    if (getCapacitorHttp()) {
      try {
        const ddg = await searchDuckDuckGoHtmlNative(query);
        results = ddg.results;
        blockedAds = ddg.blockedAds;
      } catch {
        // fall through to API fallbacks
      }
    }

    if (results.length === 0) {
      const [ddgInst, wiki, dict] = await Promise.allSettled([
        searchDuckDuckGoInstantDirect(query),
        searchMediaWikiDirect('ru.wikipedia.org', query),
        searchMediaWikiDirect('ru.wiktionary.org', query),
      ]);
      const seen = new Set<string>();
      const pushList = (list: SearchResult[]) => {
        for (const item of list) {
          if (!seen.has(item.url) && results.length < 12) {
            seen.add(item.url);
            results.push(item);
          }
        }
      };
      if (ddgInst.status === 'fulfilled') pushList(ddgInst.value);
      if (wiki.status === 'fulfilled') pushList(wiki.value);
      if (dict.status === 'fulfilled') pushList(dict.value);
    }

    return {
      query,
      engine,
      results,
      blockedAds,
      directUrl,
      error:
        engine === 'yandex' || engine === 'google'
          ? `Нажмите кнопку ниже, чтобы открыть оригинальную выдачу ${meta.label} напрямую (ниже показаны быстрые результаты без рекламы).`
          : results.length === 0
            ? `Откройте выдачу ${meta.label} напрямую по кнопке ниже.`
            : undefined,
    };
  } catch {
    return {
      query,
      engine,
      results: [],
      blockedAds: 0,
      directUrl,
      error: `Не удалось получить выдачу. Откройте ${meta.label} напрямую по кнопке ниже.`,
    };
  }
}

/**
 * Direct CORS-enabled Wikipedia / Wiktionary article loader for standalone Android APK mode.
 */
export async function fetchWikipediaPageDirect(url: string): Promise<LoadedPage | null> {
  try {
    const parsed = new URL(url);
    const match = parsed.hostname.match(/^([a-z-]+)\.(wikipedia|wiktionary)\.org$/i);
    if (!match || !parsed.pathname.startsWith('/wiki/')) return null;

    const lang = match[1].toLowerCase();
    const project = match[2].toLowerCase();
    const rawTitle = decodeURIComponent(parsed.pathname.slice('/wiki/'.length));
    const apiUrl =
      `https://${lang}.${project}.org/w/api.php?action=query&prop=extracts|pageimages` +
      `&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(rawTitle)}` +
      `&format=json&origin=*&pithumbsize=640`;

    const json = await smartGetJson<{
      query?: {
        pages?: Record<
          string,
          {title?: string; extract?: string; missing?: boolean; thumbnail?: {source?: string}}
        >;
      };
    }>(apiUrl);

    const page = Object.values(json.query?.pages || {})[0];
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
    const escHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const bodyHtml = blocks
      .map((b) => (b.type === 'heading' ? `<h2>${escHtml(b.text)}</h2>` : `<p>${escHtml(b.text)}</p>`))
      .join('\n');

    const imgUrl = page.thumbnail?.source || '';
    const imgHtml = imgUrl
      ? `<img src="${imgUrl.replace(/"/g, '&quot;')}" alt="${escHtml(title)}" referrerpolicy="no-referrer" style="max-width:100%;border-radius:12px;margin:12px 0;" />`
      : '';

    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
      body{background:#080b12;color:#e6ecf8;font-family:system-ui,-apple-system,sans-serif;line-height:1.65;margin:0;padding:18px;max-width:760px}
      h1,h2{color:#fff;font-family:system-ui,sans-serif}
      h2{margin-top:22px;color:#00f0ff;font-size:18px}
      p{margin:10px 0;font-size:15px}
    </style></head><body><h1>${escHtml(title)}</h1>${imgHtml}${bodyHtml}</body></html>`;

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
        byline: `${lang.toUpperCase()} ${project}`,
        readingMinutes: Math.max(1, Math.round(words / 200)),
        blocks,
      },
    };
  } catch {
    return null;
  }
}
