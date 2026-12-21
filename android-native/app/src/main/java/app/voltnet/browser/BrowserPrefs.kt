package app.voltnet.browser

import android.app.ActivityManager
import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

class BrowserPrefs(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("voltnet_native_v1", Context.MODE_PRIVATE)

    val isLowRamDevice: Boolean = detectLowRam(context)

    private fun detectLowRam(context: Context): Boolean {
        return try {
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            if (am == null) false
            else {
                val info = ActivityManager.MemoryInfo()
                am.getMemoryInfo(info)
                val totalGb = info.totalMem / (1024.0 * 1024.0 * 1024.0)
                am.isLowRamDevice || totalGb <= 2.5
            }
        } catch (_: Exception) {
            false
        }
    }

    var accentThemeId: String
        get() = prefs.getString("accent", "cyan") ?: "cyan"
        set(value) = prefs.edit().putString("accent", value).apply()

    var searchEngineId: String
        get() = prefs.getString("engine", "google") ?: "google"
        set(value) = prefs.edit().putString("engine", value).apply()

    var adblockEnabled: Boolean
        get() = prefs.getBoolean("adblock_enabled", true)
        set(value) = prefs.edit().putBoolean("adblock_enabled", value).apply()

    var protectionLevel: ProtectionLevel
        get() = try {
            ProtectionLevel.valueOf(prefs.getString("adblock_level", "STRICT") ?: "STRICT")
        } catch (_: Exception) {
            ProtectionLevel.STRICT
        }
        set(value) = prefs.edit().putString("adblock_level", value.name).apply()

    var blockImages: Boolean
        get() = prefs.getBoolean("block_images", false)
        set(value) = prefs.edit().putBoolean("block_images", value).apply()

    var desktopMode: Boolean
        get() = prefs.getBoolean("desktop_mode", false)
        set(value) = prefs.edit().putBoolean("desktop_mode", value).apply()

    var gamerMode: Boolean
        get() = prefs.getBoolean("gamer_mode", false)
        set(value) = prefs.edit().putBoolean("gamer_mode", value).apply()

    var showFps: Boolean
        get() = prefs.getBoolean("show_fps", false)
        set(value) = prefs.edit().putBoolean("show_fps", value).apply()

    var liteMode: Boolean
        get() = prefs.getBoolean("lite_mode", isLowRamDevice)
        set(value) = prefs.edit().putBoolean("lite_mode", value).apply()

    var autoSleepTabs: Boolean
        get() = prefs.getBoolean("auto_sleep", true)
        set(value) = prefs.edit().putBoolean("auto_sleep", value).apply()

    fun isCategoryEnabled(cat: FilterCategory): Boolean =
        prefs.getBoolean("cat_${cat.name}", true)

    fun setCategoryEnabled(cat: FilterCategory, enabled: Boolean) {
        prefs.edit().putBoolean("cat_${cat.name}", enabled).apply()
    }

    fun getDisabledHosts(): MutableSet<String> =
        prefs.getStringSet("disabled_hosts", emptySet())?.toMutableSet() ?: mutableSetOf()

    fun setDisabledHosts(hosts: Set<String>) {
        prefs.edit().putStringSet("disabled_hosts", hosts.toSet()).apply()
    }

    fun getCustomRules(): MutableSet<String> =
        prefs.getStringSet("custom_rules", emptySet())?.toMutableSet() ?: mutableSetOf()

    fun setCustomRules(rules: Set<String>) {
        prefs.edit().putStringSet("custom_rules", rules.toSet()).apply()
    }

    fun loadTotals(): ShieldTotals = ShieldTotals(
        ads = prefs.getInt("st_ads", 0),
        trackers = prefs.getInt("st_trackers", 0),
        popups = prefs.getInt("st_popups", 0),
        miners = prefs.getInt("st_miners", 0),
        cookies = prefs.getInt("st_cookies", 0),
        savedKb = prefs.getInt("st_kb", 0),
    )

    fun saveTotals(totals: ShieldTotals) {
        prefs.edit()
            .putInt("st_ads", totals.ads)
            .putInt("st_trackers", totals.trackers)
            .putInt("st_popups", totals.popups)
            .putInt("st_miners", totals.miners)
            .putInt("st_cookies", totals.cookies)
            .putInt("st_kb", totals.savedKb)
            .apply()
    }

    fun loadBookmarks(): MutableList<BookmarkEntry> {
        val raw = prefs.getString("bookmarks_json", null) ?: return DEFAULT_BOOKMARKS.toMutableList()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<BookmarkEntry>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                list.add(
                    BookmarkEntry(
                        id = obj.optString("id"),
                        title = obj.optString("title"),
                        url = obj.optString("url"),
                        accent = obj.optString("accent", "#00F0FF"),
                    ),
                )
            }
            if (list.isEmpty()) DEFAULT_BOOKMARKS.toMutableList() else list
        } catch (_: Exception) {
            DEFAULT_BOOKMARKS.toMutableList()
        }
    }

    fun saveBookmarks(items: List<BookmarkEntry>) {
        val arr = JSONArray()
        items.forEach {
            arr.put(
                JSONObject()
                    .put("id", it.id)
                    .put("title", it.title)
                    .put("url", it.url)
                    .put("accent", it.accent),
            )
        }
        prefs.edit().putString("bookmarks_json", arr.toString()).apply()
    }

    fun loadHistory(): MutableList<HistoryEntry> {
        val raw = prefs.getString("history_json", null) ?: return mutableListOf()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<HistoryEntry>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                list.add(
                    HistoryEntry(
                        title = obj.optString("title"),
                        url = obj.optString("url"),
                        visitedAt = obj.optLong("visitedAt", 0L),
                    ),
                )
            }
            list
        } catch (_: Exception) {
            mutableListOf()
        }
    }

    fun saveHistory(items: List<HistoryEntry>) {
        val arr = JSONArray()
        items.take(80).forEach {
            arr.put(
                JSONObject()
                    .put("title", it.title)
                    .put("url", it.url)
                    .put("visitedAt", it.visitedAt),
            )
        }
        prefs.edit().putString("history_json", arr.toString()).apply()
    }
}
