import * as cheerio from 'cheerio';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import {fileURLToPath} from 'node:url';
import {
  processHtmlWithAdBlock,
  type AdBlockOptions,
  type FilterCategory,
  type ProtectionLevel,
} from './server/adblock.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_REDIRECTS = 4;
const MAX_RESPONSE_BYTES = 2_500_000;
const FETCH_TIMEOUT_MS = 10_000;

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::' || norm === '::1') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true;
    if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
      return true;
    }
    if (norm.startsWith('ff')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(norm.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Некорректный адрес сайта.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Разрешены только адреса http:// и https://.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Адреса с встроенными учётными данными запрещены.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Доступ к локальным адресам запрещён.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Доступ к внутренним сетям запрещён.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, {all: true, verbatim: true});
  if (!records || records.length === 0) {
    throw new Error('Не удалось определить адрес домена.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Доступ к приватным IP-адресам запрещён.');
    }
  }
  return parsed;
}

async function safeFetchHtml(targetUrl: string): Promise<{html: string; finalUrl: string}> {
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const validated = await assertSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 VoltNet/1.0',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Сайт вернул некорректное перенаправление.');
        }
        currentUrl = new URL(location, validated.toString()).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Сайт ответил с кодом ${response.status}.`);
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        throw new Error('Эта ссылка ведёт не на веб-страницу (HTML).');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Не удалось прочитать ответ сайта.');
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }

      const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
      return {html, finalUrl: validated.toString()};
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Превышено число перенаправлений.');
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return fallback;
}

function parseLevel(value: unknown): ProtectionLevel {
  if (value === 'basic' || value === 'strict' || value === 'max') return value;
  return 'strict';
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '64kb'}));

  // Real ad-blocking browse endpoint
  app.post('/api/browse', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({error: 'Укажите корректный URL адрес.'});
      return;
    }

    const categoriesInput = req.body?.categories || {};
    const categories: Record<FilterCategory, boolean> = {
      ads: Boolean(categoriesInput.ads ?? true),
      trackers: Boolean(categoriesInput.trackers ?? true),
      popups: Boolean(categoriesInput.popups ?? true),
      miners: Boolean(categoriesInput.miners ?? true),
      cookies: Boolean(categoriesInput.cookies ?? true),
    };

    const customRules = Array.isArray(req.body?.customRules)
      ? req.body.customRules.filter((r: unknown): r is string => typeof r === 'string').slice(0, 60)
      : [];

    const options: AdBlockOptions = {
      enabled: Boolean(req.body?.adblockEnabled ?? true),
      level: parseLevel(req.body?.level),
      categories,
      customRules,
      readerTheme: req.body?.readerTheme === 'original' ? 'original' : 'cyber',
      blockImages: Boolean(req.body?.blockImages ?? false),
    };

    try {
      const {html, finalUrl} = await safeFetchHtml(rawUrl);
      const processed = processHtmlWithAdBlock(html, finalUrl, options);
      res.json(processed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не удалось загрузить страницу.';
      res.status(502).json({error: message});
    }
  });

  // Multi-engine ad-free web search
  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 200) : '';
    const rawEngine = typeof req.query.engine === 'string' ? req.query.engine : 'duckduckgo';
    const engine = ['duckduckgo', 'wikipedia', 'mojeek', 'brave', 'yandex', 'google'].includes(rawEngine)
      ? rawEngine
      : 'duckduckgo';
    if (!q) {
      res.status(400).json({error: 'Введите поисковый запрос.'});
      return;
    }

    const directUrls: Record<string, string> = {
      duckduckgo: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
      wikipedia: `https://ru.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
      brave: `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
      mojeek: `https://www.mojeek.com/search?q=${encodeURIComponent(q)}`,
      yandex: `https://yandex.ru/search/?text=${encodeURIComponent(q)}`,
      google: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    };
    const directUrl = directUrls[engine];
    const adblockActive = parseBool(req.query.adblock, true);

    // Engines with strict server-side captchas return a clean direct link immediately
    if (engine === 'yandex' || engine === 'google') {
      res.json({
        query: q,
        engine,
        results: [],
        blockedAds: 0,
        adblockActive,
        directUrl,
        error: `Прямой просмотр ${engine === 'yandex' ? 'Яндекса' : 'Google'} ограничен защитой от ботов. Нажмите кнопку ниже, чтобы открыть выдачу напрямую, или переключитесь на DuckDuckGo / Википедию.`,
      });
      return;
    }

    // Fast official MediaWiki JSON API for Wikipedia RU (ultra-lightweight for 2 GB RAM)
    if (engine === 'wikipedia') {
      const apiUrl = `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=1&format=json&srlimit=10`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const resp = await fetch(apiUrl, {
          signal: controller.signal,
          headers: {'User-Agent': 'VoltNetBrowser/1.0 (https://voltnet.local)'},
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = (await resp.json()) as {
          query?: {search?: Array<{title: string; snippet?: string; pageid: number}>};
        };
        const items = json.query?.search || [];
        const results = items.map((item) => {
          const cleanSnippet = cheerio.load(item.snippet || '').text().replace(/\s+/g, ' ').trim();
          return {
            title: item.title,
            url: `https://ru.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
            snippet: cleanSnippet,
            domain: 'ru.wikipedia.org',
          };
        });
        res.json({query: q, engine, results, blockedAds: 0, adblockActive, directUrl});
      } catch {
        res.status(502).json({
          query: q,
          engine,
          results: [],
          blockedAds: 0,
          directUrl,
          error: 'Не удалось связаться с Википедией. Попробуйте DuckDuckGo или откройте напрямую.',
        });
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    try {
      const results: Array<{title: string; url: string; snippet: string; domain: string}> = [];
      let blockedAds = 0;

      if (engine === 'mojeek') {
        const {html} = await safeFetchHtml(`https://www.mojeek.com/search?q=${encodeURIComponent(q)}`);
        const $ = cheerio.load(html);
        $('ul.results-standard > li').each((_, el) => {
          const $el = $(el);
          const $link = $el.find('a.ob').first();
          const title = $link.text().replace(/\s+/g, ' ').trim();
          const href = $link.attr('href') || '';
          const snippet = $el.find('p.s').first().text().replace(/\s+/g, ' ').trim();
          if (!href.startsWith('http://') && !href.startsWith('https://')) return;
          let domain = href;
          try {
            domain = new URL(href).hostname.replace(/^www\./, '');
          } catch {
            // ignore
          }
          if (title && results.length < 12) results.push({title, url: href, snippet, domain});
        });
      } else if (engine === 'brave') {
        const {html} = await safeFetchHtml(`https://search.brave.com/search?q=${encodeURIComponent(q)}&source=web`);
        const $ = cheerio.load(html);
        $('.snippet[data-type="web"]').each((_, el) => {
          const $el = $(el);
          const $link = $el.find('a[href^="http"]').first();
          const href = $link.attr('href') || '';
          const title = ($el.find('.title').first().text() || $link.text()).replace(/\s+/g, ' ').trim();
          const snippet = $el.find('.snippet-description').first().text().replace(/\s+/g, ' ').trim();
          if (!href.startsWith('http://') && !href.startsWith('https://')) return;
          let domain = href;
          try {
            domain = new URL(href).hostname.replace(/^www\./, '');
          } catch {
            // ignore
          }
          if (title && results.length < 12) results.push({title, url: href, snippet, domain});
        });
      } else {
        const {html} = await safeFetchHtml(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=ru-ru`);
        const $ = cheerio.load(html);
        $('.result').each((_, el) => {
          const $el = $(el);
          if ($el.hasClass('result--ad') || $el.find('.badge--ad').length > 0) {
            blockedAds += 1;
            return;
          }
          const $link = $el.find('a.result__a').first();
          const title = $link.text().replace(/\s+/g, ' ').trim();
          let href = $link.attr('href') || '';
          const snippet = $el.find('.result__snippet').first().text().replace(/\s+/g, ' ').trim();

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

          let domain = href;
          try {
            domain = new URL(href).hostname.replace(/^www\./, '');
          } catch {
            // ignore
          }

          if (title && results.length < 12) {
            results.push({title, url: href, snippet, domain});
          }
        });
      }

      res.json({
        query: q,
        engine,
        results,
        blockedAds,
        adblockActive,
        directUrl,
      });
    } catch {
      res.status(502).json({
        query: q,
        engine,
        results: [],
        blockedAds: 0,
        directUrl,
        error: 'Поиск временно недоступен. Попробуйте другой поисковик или откройте выдачу напрямую.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-ws-client',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return {
                code: code.replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled in proxy mode */',
                ),
                map: null,
              };
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoltNet Browser server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
