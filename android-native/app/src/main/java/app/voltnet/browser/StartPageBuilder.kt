package app.voltnet.browser

object StartPageBuilder {

    private fun esc(text: String): String =
        text.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&#39;")

    fun buildNewTabHtml(
        theme: NeonTheme,
        engine: SearchEnginePreset,
        totals: ShieldTotals,
        bookmarks: List<BookmarkEntry>,
        gamerMode: Boolean,
        liteMode: Boolean,
        incognito: Boolean,
    ): String {
        val accent = if (incognito) "#A855F7" else theme.primaryHex
        val savedMb = String.format(java.util.Locale.US, "%.1f", totals.savedKb / 1024.0)
        val glowCss = if (liteMode) "" else "box-shadow:0 0 18px ${accent}33;"
        val bgCss = if (liteMode) "#07090F" else "radial-gradient(circle at 18% 0%, ${accent}22 0%, #07090F 52%), #07090F"

        val tilesHtml = bookmarks.joinToString("") { bm ->
            val letter = esc(bm.title.take(1).uppercase())
            val color = esc(bm.accent)
            """
            <a class="tile" href="${esc(bm.url)}">
              <div class="icon" style="border-color:${color}66;color:${color};">${letter}</div>
              <div class="label">${esc(bm.title)}</div>
            </a>
            """.trimIndent()
        }

        val gamerHtml = if (gamerMode) {
            val gTiles = GAMER_SHORTCUTS.joinToString("") { bm ->
                val letter = esc(bm.title.take(1).uppercase())
                val color = esc(bm.accent)
                """
                <a class="tile" href="${esc(bm.url)}">
                  <div class="icon" style="border-color:${color}66;color:${color};">${letter}</div>
                  <div class="label">${esc(bm.title)}</div>
                </a>
                """.trimIndent()
            }
            """
            <div class="section-title" style="color:${accent}">ГЕЙМЕРСКИЙ ХАБ</div>
            <div class="grid">${gTiles}</div>
            """.trimIndent()
        } else ""

        val enginesHtml = SEARCH_ENGINES.joinToString("") { e ->
            val active = e.id == engine.id
            val cls = if (active) "chip active" else "chip"
            val style = if (active) "border-color:${accent};color:${accent};background:${accent}20;" else ""
            val targetHost = when (e.id) {
                "google" -> "https://www.google.com/"
                "yandex" -> "https://yandex.ru/"
                "duckduckgo" -> "https://duckduckgo.com/"
                "brave" -> "https://search.brave.com/"
                "wikipedia" -> "https://ru.wikipedia.org/"
                "github" -> "https://github.com/"
                else -> "https://ru.stackoverflow.com/"
            }
            "<a class=\"$cls\" style=\"$style\" href=\"${esc(targetHost)}\">${esc(e.label)}</a>"
        }

        return """
        <!doctype html>
        <html lang="ru">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
          <style>
            *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
            body{margin:0;padding:20px 16px 28px;background:${bgCss};color:#F1F5F9;font-family:system-ui,-apple-system,sans-serif;min-height:100vh;}
            .hero{text-align:center;margin:10px 0 18px;}
            .badge{display:inline-block;padding:4px 10px;border:1px solid ${accent}55;border-radius:8px;color:${accent};font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;}
            h1{margin:10px 0 4px;font-size:30px;font-weight:800;letter-spacing:.04em;color:#fff;}
            h1 span{color:${accent};}
            .sub{margin:0;color:#8A97B2;font-size:13px;}
            .stats{display:flex;gap:10px;margin:18px 0;}
            .stat{flex:1;background:#0E1320;border:1px solid #232F48;border-radius:14px;padding:12px;text-align:center;${glowCss}}
            .stat .val{font-size:20px;font-weight:800;color:${accent};font-variant-numeric:tabular-nums;}
            .stat .lbl{font-size:11px;color:#8A97B2;margin-top:2px;}
            .chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 18px;justify-content:center;}
            .chip{text-decoration:none;color:#CBD5E1;background:#0E1320;border:1px solid #232F48;border-radius:10px;padding:7px 11px;font-size:12px;font-weight:600;}
            .section-title{font-size:11px;font-weight:700;letter-spacing:.1em;color:#8A97B2;margin:18px 0 10px;text-transform:uppercase;}
            .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;}
            .tile{display:flex;flex-direction:column;align-items:center;text-decoration:none;color:#E2E8F0;background:#0E1320;border:1px solid #232F48;border-radius:14px;padding:12px 6px;}
            .tile:active{border-color:${accent};transform:scale(.97);}
            .icon{width:40px;height:40px;border-radius:12px;border:1px solid #232F48;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;background:#141B2D;}
            .label{margin-top:7px;font-size:11px;font-weight:600;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
            .mode{margin-top:20px;text-align:center;font-size:11px;color:#64748B;}
          </style>
        </head>
        <body>
          <div class="hero">
            <div class="badge">${if (incognito) "ИНКОГНИТО" else "НАТИВНЫЙ WEBVIEW · 32-БИТ"}</div>
            <h1>Volt<span>Net</span></h1>
            <p class="sub">${if (incognito) "История и следы не сохраняются" else "Введите запрос в адресной строке выше — работают Google, Яндекс, DuckDuckGo и все сайты"}</p>
          </div>

          <div class="stats">
            <div class="stat">
              <div class="val">${totals.totalBlocked}</div>
              <div class="lbl">Заблокировано</div>
            </div>
            <div class="stat">
              <div class="val">${savedMb} МБ</div>
              <div class="lbl">Сэкономлено</div>
            </div>
            <div class="stat">
              <div class="val">${if (liteMode) "2 ГБ" else "ПОЛН."}</div>
              <div class="lbl">Режим ОЗУ</div>
            </div>
          </div>

          <div class="section-title">Быстрый доступ к поисковикам</div>
          <div class="chips">${enginesHtml}</div>

          <div class="section-title">Экспресс-панель</div>
          <div class="grid">${tilesHtml}</div>

          ${gamerHtml}

          <div class="mode">Поиск по умолчанию: ${esc(engine.label)} · Нажмите 🛡 слева вверху для настроек блокировки</div>
        </body>
        </html>
        """.trimIndent()
    }

    fun buildAdTestHtml(theme: NeonTheme, adblockEnabled: Boolean): String {
        val accent = theme.primaryHex
        val statusColor = if (adblockEnabled) "#00FF88" else "#FF3B5C"
        val statusText = if (adblockEnabled) "ЩИТ АКТИВЕН — СЕТЕВОЙ ФИЛЬТР РАБОТАЕТ" else "ЩИТ ВЫКЛЮЧЕН — РЕКЛАМА НЕ ФИЛЬТРУЕТСЯ"
        val items = listOf(
            Triple("pagead2.googlesyndication.com", "Рекламный баннер", "148 КБ"),
            Triple("an.yandex.ru/rtb-block", "Тизерная реклама", "112 КБ"),
            Triple("mc.yandex.ru/metrika", "Трекер поведения", "44 КБ"),
            Triple("pixel.facebook.com/tr", "Скрытый пиксель 1×1", "12 КБ"),
            Triple("popads.net/interstitial", "Всплывающее окно", "96 КБ"),
            Triple("coinhive.com/lib/miner.js", "Скрипт майнинга", "74 КБ"),
        )
        val rows = items.joinToString("") { (host, reason, kb) ->
            val tag = if (adblockEnabled) "ЗАБЛОКИРОВАНО" else "РАЗРЕШЕНО"
            val tagColor = if (adblockEnabled) "#00FF88" else "#FF3B5C"
            """
            <div class="row">
              <div>
                <div class="host">${esc(host)}</div>
                <div class="reason">${esc(reason)} · ${esc(kb)}</div>
              </div>
              <div class="tag" style="color:${tagColor};border-color:${tagColor}55;">${tag}</div>
            </div>
            """.trimIndent()
        }
        return """
        <!doctype html>
        <html lang="ru">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <style>
            *{box-sizing:border-box;}
            body{margin:0;padding:20px 16px;background:#07090F;color:#F1F5F9;font-family:system-ui,-apple-system,sans-serif;}
            .banner{border:1px solid ${statusColor}66;background:${statusColor}14;border-radius:14px;padding:16px;text-align:center;margin-bottom:16px;}
            .status{color:${statusColor};font-size:12px;font-weight:800;letter-spacing:.08em;}
            h1{margin:8px 0 4px;font-size:22px;}
            p{margin:0;color:#94A3B8;font-size:13px;}
            .row{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#0E1320;border:1px solid #232F48;border-radius:12px;padding:12px;margin-bottom:8px;}
            .host{font-family:monospace;font-size:12px;color:#E2E8F0;word-break:break-all;}
            .reason{font-size:11px;color:#8A97B2;margin-top:2px;}
            .tag{font-size:10px;font-weight:800;border:1px solid;border-radius:6px;padding:4px 7px;white-space:nowrap;}
            .btn{display:inline-block;margin-top:12px;text-decoration:none;background:${accent};color:#041016;font-weight:800;font-size:13px;padding:10px 18px;border-radius:10px;}
          </style>
        </head>
        <body>
          <div class="banner">
            <div class="status">${statusText}</div>
            <h1>Проверка щита VoltNet</h1>
            <p>В реальном WebView все домены ниже перехватываются в shouldInterceptRequest до загрузки.</p>
            <a class="btn" href="${VoltNetUrls.NEWTAB}">Вернуться на главную</a>
          </div>
          ${rows}
        </body>
        </html>
        """.trimIndent()
    }
}
