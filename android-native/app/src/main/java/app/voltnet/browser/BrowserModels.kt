package app.voltnet.browser

import android.os.Bundle
import java.net.URLEncoder
import java.util.UUID

object VoltNetUrls {
    const val NEWTAB = "voltnet://newtab"
    const val ADTEST = "voltnet://adtest"
}

enum class FilterCategory(val label: String) {
    ADS("Реклама"),
    TRACKERS("Трекеры"),
    POPUPS("Всплывающие окна"),
    MINERS("Майнеры"),
    COOKIES("Баннеры куки"),
}

enum class ProtectionLevel(val label: String) {
    BASIC("Базовый"),
    STRICT("Строгий"),
    MAX("Максимум"),
}

data class NeonTheme(
    val id: String,
    val label: String,
    val primaryHex: String,
    val secondaryHex: String,
)

val NEON_THEMES = listOf(
    NeonTheme("cyan", "Кибер-циан", "#00F0FF", "#FF2A85"),
    NeonTheme("magenta", "Токио-маджента", "#FF2E93", "#A855F7"),
    NeonTheme("amber", "Нео-янтарь", "#FFB800", "#00E5FF"),
    NeonTheme("matrix", "Матрица", "#00FF88", "#00D4FF"),
    NeonTheme("crimson", "Алый протокол", "#FF3B5C", "#FF9D00"),
    NeonTheme("violet", "Ультрафиолет", "#A855F7", "#22D3EE"),
)

data class SearchEnginePreset(
    val id: String,
    val label: String,
    val shortLabel: String,
    private val template: String,
) {
    fun buildUrl(query: String): String {
        val encoded = URLEncoder.encode(query, "UTF-8")
        return template.replace("%s", encoded)
    }
}

val SEARCH_ENGINES = listOf(
    SearchEnginePreset("google", "Google", "G", "https://www.google.com/search?q=%s"),
    SearchEnginePreset("yandex", "Яндекс", "Я", "https://yandex.ru/search/?text=%s"),
    SearchEnginePreset("duckduckgo", "DuckDuckGo", "DDG", "https://duckduckgo.com/?q=%s"),
    SearchEnginePreset("brave", "Brave Search", "B", "https://search.brave.com/search?q=%s"),
    SearchEnginePreset("wikipedia", "Википедия", "W", "https://ru.wikipedia.org/w/index.php?search=%s"),
    SearchEnginePreset("github", "GitHub", "GH", "https://github.com/search?q=%s"),
    SearchEnginePreset("stackoverflow", "StackOverflow", "SO", "https://ru.stackoverflow.com/search?q=%s"),
)

data class BookmarkEntry(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val url: String,
    val accent: String = "#00F0FF",
)

data class HistoryEntry(
    val title: String,
    val url: String,
    val visitedAt: Long = System.currentTimeMillis(),
)

data class BlockedHit(
    val host: String,
    val category: FilterCategory,
    val reason: String,
    val savedKb: Int,
)

data class ShieldTotals(
    var ads: Int = 0,
    var trackers: Int = 0,
    var popups: Int = 0,
    var miners: Int = 0,
    var cookies: Int = 0,
    var savedKb: Int = 0,
) {
    val totalBlocked: Int
        get() = ads + trackers + popups + miners + cookies
}

data class TabRecord(
    val id: String = UUID.randomUUID().toString(),
    var url: String = VoltNetUrls.NEWTAB,
    var title: String = "Новая вкладка",
    var incognito: Boolean = false,
    var hibernated: Boolean = false,
    var savedState: Bundle? = null,
    val blockedHits: MutableList<BlockedHit> = mutableListOf(),
)

val DEFAULT_BOOKMARKS = listOf(
    BookmarkEntry("bm-google", "Google", "https://www.google.com/", "#00F0FF"),
    BookmarkEntry("bm-yandex", "Яндекс", "https://yandex.ru/", "#FF3B5C"),
    BookmarkEntry("bm-ddg", "DuckDuckGo", "https://duckduckgo.com/", "#FFB800"),
    BookmarkEntry("bm-youtube", "YouTube", "https://m.youtube.com/", "#FF2E93"),
    BookmarkEntry("bm-wiki", "Википедия", "https://ru.wikipedia.org/", "#A855F7"),
    BookmarkEntry("bm-habr", "Хабр", "https://habr.com/ru/articles/", "#38BDF8"),
    BookmarkEntry("bm-github", "GitHub", "https://github.com/", "#00FF88"),
    BookmarkEntry("bm-adtest", "Тест щита", VoltNetUrls.ADTEST, "#00F0FF"),
)

val GAMER_SHORTCUTS = listOf(
    BookmarkEntry("gm-lichess", "Lichess", "https://lichess.org/", "#00FF88"),
    BookmarkEntry("gm-itch", "itch.io HTML5", "https://itch.io/games/html5", "#FF3B5C"),
    BookmarkEntry("gm-liquipedia", "Liquipedia", "https://liquipedia.net/", "#00F0FF"),
    BookmarkEntry("gm-pcgw", "PCGamingWiki", "https://www.pcgamingwiki.com/wiki/Home", "#FFB800"),
)

fun findTheme(id: String): NeonTheme = NEON_THEMES.firstOrNull { it.id == id } ?: NEON_THEMES.first()

fun findSearchEngine(id: String): SearchEnginePreset =
    SEARCH_ENGINES.firstOrNull { it.id == id } ?: SEARCH_ENGINES.first()

fun extractHostName(rawUrl: String): String {
    if (rawUrl == VoltNetUrls.NEWTAB) return "voltnet://newtab"
    if (rawUrl == VoltNetUrls.ADTEST) return "demo.voltnet.local"
    return try {
        val uri = android.net.Uri.parse(rawUrl)
        (uri.host ?: rawUrl).removePrefix("www.").lowercase()
    } catch (_: Exception) {
        rawUrl
    }
}

fun normalizeUserInput(raw: String, engine: SearchEnginePreset): String {
    val input = raw.trim()
    if (input.isEmpty()) return VoltNetUrls.NEWTAB
    if (input == VoltNetUrls.NEWTAB || input == VoltNetUrls.ADTEST) return input
    if (input.startsWith("http://", true) || input.startsWith("https://", true)) return input

    val domainRegex = Regex("""^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/:?#].*)?$""")
    if (!input.contains(" ") && domainRegex.matches(input)) {
        return "https://$input"
    }
    return engine.buildUrl(input)
}
