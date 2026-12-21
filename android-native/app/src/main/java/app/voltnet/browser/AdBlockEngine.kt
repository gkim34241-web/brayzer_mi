package app.voltnet.browser

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

class AdBlockEngine(private val prefs: BrowserPrefs) {

    @Volatile
    private var disabledHosts: Set<String> = prefs.getDisabledHosts().toSet()

    @Volatile
    private var customRules: Set<String> = prefs.getCustomRules().toSet()

    fun refreshRules() {
        disabledHosts = prefs.getDisabledHosts().toSet()
        customRules = prefs.getCustomRules().toSet()
    }

    fun isHostProtected(pageHost: String): Boolean {
        if (!prefs.adblockEnabled) return false
        val clean = pageHost.removePrefix("www.").lowercase()
        return !disabledHosts.contains(clean)
    }

    fun inspectRequest(requestUrl: String, pageHost: String): BlockedHit? {
        if (!isHostProtected(pageHost)) return null
        val uri = try {
            Uri.parse(requestUrl)
        } catch (_: Exception) {
            return null
        }
        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "http" && scheme != "https") return null

        val reqHost = (uri.host ?: return null).removePrefix("www.").lowercase()
        val path = (uri.path ?: "").lowercase()
        val full = requestUrl.lowercase()

        // Custom user rules
        for (rule in customRules) {
            val r = rule.trim().lowercase().removePrefix("||").removeSuffix("^")
            if (r.isNotEmpty() && (reqHost == r || reqHost.endsWith(".$r") || full.contains(r))) {
                return BlockedHit(reqHost, FilterCategory.ADS, "Пользовательское правило", 64)
            }
        }

        // Domain match against categorized blocklists
        if (prefs.isCategoryEnabled(FilterCategory.MINERS) && matchesDomain(reqHost, MINER_DOMAINS)) {
            return BlockedHit(reqHost, FilterCategory.MINERS, "Скрипт майнинга", 74)
        }
        if (prefs.isCategoryEnabled(FilterCategory.POPUPS) && matchesDomain(reqHost, POPUP_DOMAINS)) {
            return BlockedHit(reqHost, FilterCategory.POPUPS, "Всплывающая реклама / попандер", 96)
        }
        if (prefs.isCategoryEnabled(FilterCategory.TRACKERS) && matchesDomain(reqHost, TRACKER_DOMAINS)) {
            return BlockedHit(reqHost, FilterCategory.TRACKERS, "Трекер / аналитика", 42)
        }
        if (prefs.isCategoryEnabled(FilterCategory.ADS) && matchesDomain(reqHost, AD_DOMAINS)) {
            return BlockedHit(reqHost, FilterCategory.ADS, "Рекламная сеть", 128)
        }

        // Strict / Max path heuristics (never block main page URL itself)
        val level = prefs.protectionLevel
        if (reqHost != pageHost.removePrefix("www.").lowercase() || path.endsWith(".js")) {
            if (prefs.isCategoryEnabled(FilterCategory.MINERS) &&
                (path.contains("coinhive") || path.contains("cryptonight") || path.contains("/miner.js"))
            ) {
                return BlockedHit(reqHost, FilterCategory.MINERS, "Обнаружен майнер", 74)
            }
            if (prefs.isCategoryEnabled(FilterCategory.TRACKERS) &&
                (path.contains("/gtag/js") || path.contains("fbevents.js") || path.contains("/metrika/tag.js") || path.contains("analytics.js"))
            ) {
                return BlockedHit(reqHost, FilterCategory.TRACKERS, "Скрипт отслеживания", 48)
            }
            if (prefs.isCategoryEnabled(FilterCategory.ADS) && (level == ProtectionLevel.STRICT || level == ProtectionLevel.MAX)) {
                if (path.contains("/pagead/") || path.contains("/adserver") || path.contains("/adsbygoogle") || path.contains("/rtb/") || path.contains("/prebid")) {
                    return BlockedHit(reqHost, FilterCategory.ADS, "Рекламный скрипт", 110)
                }
            }
            if (level == ProtectionLevel.MAX && prefs.isCategoryEnabled(FilterCategory.ADS)) {
                if (path.contains("/banners/") || path.contains("/promo/") || path.contains("/popunder")) {
                    return BlockedHit(reqHost, FilterCategory.ADS, "Макс. фильтр рекламы", 92)
                }
            }
        }

        return null
    }

    fun emptyResponse(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

    fun buildCosmeticCss(pageHost: String): String? {
        if (!isHostProtected(pageHost)) return null
        val selectors = mutableListOf<String>()

        if (prefs.isCategoryEnabled(FilterCategory.ADS)) {
            selectors.addAll(
                listOf(
                    "ins.adsbygoogle",
                    "[id^='google_ads_iframe']",
                    "[id^='yandex_rtb_']",
                    ".ya-direct-box",
                    ".ad-banner",
                    ".ad-container",
                    ".ad-slot",
                    ".adsbox",
                    ".sponsored-post",
                    "iframe[src*='doubleclick.net']",
                    "iframe[src*='googlesyndication']",
                    "iframe[src*='an.yandex.ru']",
                ),
            )
        }
        if (prefs.isCategoryEnabled(FilterCategory.COOKIES) && prefs.protectionLevel != ProtectionLevel.BASIC) {
            selectors.addAll(
                listOf(
                    "#onetrust-banner-sdk",
                    "#cookie-banner",
                    ".cookie-banner",
                    ".cookie-consent",
                    ".cookie-notice",
                    ".cookies-popup",
                    "[aria-label*='cookie' i]",
                    "[class*='cookie-consent' i]",
                ),
            )
        }
        if (prefs.isCategoryEnabled(FilterCategory.POPUPS)) {
            selectors.addAll(
                listOf(
                    ".popunder-overlay",
                    ".interstitial-ad",
                    ".push-subscribe-popup",
                ),
            )
        }

        if (selectors.isEmpty()) return null
        val css = selectors.joinToString(",") + "{display:none!important;visibility:hidden!important;height:0!important;max-height:0!important;pointer-events:none!important;}"
        return "(function(){try{var s=document.getElementById('vn-adblock-css');if(!s){s=document.createElement('style');s.id='vn-adblock-css';(document.head||document.documentElement).appendChild(s);}s.textContent=" +
            quoteJs(css) +
            ";}catch(e){}})();"
    }

    private fun quoteJs(value: String): String =
        "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "") + "\""

    private fun matchesDomain(host: String, set: HashSet<String>): Boolean {
        var current = host
        while (true) {
            if (set.contains(current)) return true
            val dot = current.indexOf('.')
            if (dot == -1) return false
            current = current.substring(dot + 1)
        }
    }

    companion object {
        private val AD_DOMAINS = hashSetOf(
            "doubleclick.net",
            "googlesyndication.com",
            "googleadservices.com",
            "adservice.google.com",
            "pagead2.googlesyndication.com",
            "tpc.googlesyndication.com",
            "ads.youtube.com",
            "an.yandex.ru",
            "bs.yandex.ru",
            "yabs.yandex.ru",
            "direct.yandex.ru",
            "adfox.ru",
            "banners.adfox.ru",
            "ads.mail.ru",
            "target.my.com",
            "r.mradx.net",
            "top-fwz1.mail.ru",
            "ad.mail.ru",
            "relap.io",
            "taboola.com",
            "cdn.taboola.com",
            "outbrain.com",
            "widgets.outbrain.com",
            "criteo.com",
            "criteo.net",
            "static.criteo.net",
            "adnxs.com",
            "rubiconproject.com",
            "pubmatic.com",
            "openx.net",
            "casalemedia.com",
            "amazon-adsystem.com",
            "advertising.com",
            "adroll.com",
            "mgid.com",
            "marketgid.com",
            "lentainform.com",
            "smi2.ru",
            "smi2.net",
            "directadvert.ru",
            "teasernet.com",
            "bodyclick.net",
            "begun.ru",
            "rotabanner.com",
            "admitad.com",
            "actionpay.ru",
            "trafmag.com",
            "moatads.com",
            "serving-sys.com",
            "smartadserver.com",
            "bidswitch.net",
            "revcontent.com",
            "zergnet.com",
            "buysellads.com",
            "carbonads.net",
            "adcolony.com",
            "unityads.unity3d.com",
            "applovin.com",
            "vungle.com",
            "inmobi.com",
            "chartboost.com",
            "adsafeprotected.com",
            "33across.com",
            "medianet.com",
            "media.net",
            "lijit.com",
            "sovrn.com",
            "gumgum.com",
            "sharethrough.com",
            "kargo.com",
            "teads.tv",
            "spotxchange.com",
            "springserve.com",
            "undertone.com",
            "zedo.com",
            "exoclick.com",
            "juicyads.com",
            "trafficjunky.com",
            "trafficfactory.biz",
            "plugrush.com",
        )

        private val TRACKER_DOMAINS = hashSetOf(
            "google-analytics.com",
            "googletagmanager.com",
            "analytics.google.com",
            "mc.yandex.ru",
            "mc.yandex.com",
            "metrika.yandex.ru",
            "informer.yandex.ru",
            "top.mail.ru",
            "counter.yadro.ru",
            "counter.rambler.ru",
            "kraken.rambler.ru",
            "tns-counter.ru",
            "pixel.facebook.com",
            "connect.facebook.net",
            "analytics.tiktok.com",
            "ads-twitter.com",
            "analytics.twitter.com",
            "static.ads-twitter.com",
            "scorecardresearch.com",
            "quantserve.com",
            "hotjar.com",
            "static.hotjar.com",
            "clarity.ms",
            "mixpanel.com",
            "amplitude.com",
            "segment.io",
            "segment.com",
            "heapanalytics.com",
            "fullstory.com",
            "crazyegg.com",
            "mouseflow.com",
            "luckyorange.com",
            "inspectlet.com",
            "branch.io",
            "adjust.com",
            "appsflyer.com",
            "appmetrica.yandex.net",
            "report.appmetrica.yandex.net",
            "bugsnag.com",
            "sentry.io",
            "newrelic.com",
            "nr-data.net",
            "demdex.net",
            "omtrdc.net",
            "bluekai.com",
            "krxd.net",
            "rlcdn.com",
            "tapad.com",
            "agkn.com",
            "exelator.com",
            "eyeota.net",
            "lotame.com",
            "crwdcntrl.net",
            "mathtag.com",
            "adsrvr.org",
            "turn.com",
            "doubleverify.com",
            "onesignal.com",
        )

        private val POPUP_DOMAINS = hashSetOf(
            "popads.net",
            "popcash.net",
            "propellerads.com",
            "pushwoosh.com",
            "adcash.com",
            "clickadu.com",
            "hilltopads.net",
            "popmyads.com",
            "onclickads.net",
            "deloplen.com",
            "pushengage.com",
            "notix.io",
            "richpush.co",
            "evadav.com",
            "galaksion.com",
            "zeroredirect1.com",
            "ero-advertising.com",
            "trafficstars.com",
            "adsterra.com",
            "highperformanceformat.com",
            "effectivegatecpm.com",
        )

        private val MINER_DOMAINS = hashSetOf(
            "coinhive.com",
            "coin-hive.com",
            "authedmine.com",
            "crypto-loot.com",
            "cryptoloot.pro",
            "jsecoin.com",
            "minero.cc",
            "webmine.pro",
            "monerominer.rocks",
            "ppoi.org",
            "coinimp.com",
            "minr.pw",
            "afminer.com",
            "webminerpool.com",
        )
    }
}
