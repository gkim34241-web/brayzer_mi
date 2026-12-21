package app.voltnet.browser

import android.annotation.SuppressLint
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.text.Editable
import android.text.TextWatcher
import android.view.Choreographer
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity(), Choreographer.FrameCallback {

    private lateinit var prefs: BrowserPrefs
    private lateinit var adBlock: AdBlockEngine
    private lateinit var totals: ShieldTotals
    private lateinit var bookmarks: MutableList<BookmarkEntry>
    private lateinit var history: MutableList<HistoryEntry>

    private val tabs = mutableListOf<TabRecord>()
    private var activeTabIndex = 0
    private var webView: WebView? = null
    private var defaultUserAgent = ""
    private var currentPageHost = ""
    private var isLoading = false

    // Views
    private lateinit var browserChrome: LinearLayout
    private lateinit var topBar: LinearLayout
    private lateinit var bottomBar: LinearLayout
    private lateinit var omniboxWrap: LinearLayout
    private lateinit var omniboxInput: EditText
    private lateinit var lockIcon: TextView
    private lateinit var btnClearUrl: TextView
    private lateinit var btnShield: TextView
    private lateinit var btnReload: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var webViewHost: FrameLayout
    private lateinit var btnBack: TextView
    private lateinit var btnForward: TextView
    private lateinit var btnHome: TextView
    private lateinit var btnTabs: TextView
    private lateinit var btnGamer: TextView
    private lateinit var btnMenu: TextView
    private lateinit var fpsHud: TextView
    private lateinit var fullscreenContainer: FrameLayout

    // Fullscreen video state
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    // Real Choreographer FPS counter (lightweight, only runs when showFps is true)
    private var fpsActive = false
    private var fpsFrameCount = 0
    private var fpsLastWindowMs = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = BrowserPrefs(this)
        adBlock = AdBlockEngine(prefs)
        totals = prefs.loadTotals()
        bookmarks = prefs.loadBookmarks()
        history = prefs.loadHistory()

        bindViews()
        setupListeners()
        setupBackNavigation()

        // Create initial WebView and first tab (single WebView architecture for 2 GB RAM)
        createSingleWebView()
        tabs.add(TabRecord())
        activeTabIndex = 0

        applyTheme()
        updateFpsLoopState()

        val initialUri = intent?.data?.toString()
        if (!initialUri.isNullOrBlank() && (initialUri.startsWith("http://") || initialUri.startsWith("https://"))) {
            navigateTo(initialUri)
        } else {
            loadCurrentTab()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val incoming = intent.data?.toString()
        if (!incoming.isNullOrBlank() && (incoming.startsWith("http://") || incoming.startsWith("https://"))) {
            openNewTab(incoming, incognito = false)
        }
    }

    private fun bindViews() {
        browserChrome = findViewById(R.id.browserChrome)
        topBar = findViewById(R.id.topBar)
        bottomBar = findViewById(R.id.bottomBar)
        omniboxWrap = findViewById(R.id.omniboxWrap)
        omniboxInput = findViewById(R.id.omniboxInput)
        lockIcon = findViewById(R.id.lockIcon)
        btnClearUrl = findViewById(R.id.btnClearUrl)
        btnShield = findViewById(R.id.btnShield)
        btnReload = findViewById(R.id.btnReload)
        progressBar = findViewById(R.id.progressBar)
        webViewHost = findViewById(R.id.webViewHost)
        btnBack = findViewById(R.id.btnBack)
        btnForward = findViewById(R.id.btnForward)
        btnHome = findViewById(R.id.btnHome)
        btnTabs = findViewById(R.id.btnTabs)
        btnGamer = findViewById(R.id.btnGamer)
        btnMenu = findViewById(R.id.btnMenu)
        fpsHud = findViewById(R.id.fpsHud)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)
    }

    private fun currentTab(): TabRecord {
        if (tabs.isEmpty()) {
            tabs.add(TabRecord())
            activeTabIndex = 0
        }
        if (activeTabIndex < 0 || activeTabIndex >= tabs.size) activeTabIndex = 0
        return tabs[activeTabIndex]
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createSingleWebView() {
        WebView.setWebContentsDebuggingEnabled(false)
        val wv = WebView(this)
        wv.layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
        )
        wv.setBackgroundColor(Color.parseColor("#07090F"))

        val s = wv.settings
        defaultUserAgent = s.userAgentString
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.loadWithOverviewMode = true
        s.useWideViewPort = true
        s.builtInZoomControls = true
        s.displayZoomControls = false
        s.setSupportMultipleWindows(false)
        s.javaScriptCanOpenWindowsAutomatically = false
        s.mediaPlaybackRequiresUserGesture = true
        s.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        s.allowFileAccess = false
        s.allowContentAccess = false
        @Suppress("DEPRECATION")
        s.allowFileAccessFromFileURLs = false
        @Suppress("DEPRECATION")
        s.allowUniversalAccessFromFileURLs = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.safeBrowsingEnabled = true
        }
        applyWebViewPerformanceSettings(s)

        val cm = CookieManager.getInstance()
        cm.setAcceptCookie(true)
        cm.setAcceptThirdPartyCookies(wv, !currentTab().incognito)

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return true
                return handleCustomOrUnsafeUrl(url)
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?,
            ): WebResourceResponse? {
                val url = request?.url?.toString() ?: return null
                if (url.startsWith("voltnet://")) return null
                val tabHost = currentPageHost
                val hit = adBlock.inspectRequest(url, tabHost)
                if (hit != null) {
                    runOnUiThread { recordBlockedHit(hit) }
                    return adBlock.emptyResponse()
                }
                return null
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                isLoading = true
                btnReload.text = "✕"
                if (url != null && !url.startsWith("voltnet://") && url != "about:blank") {
                    currentTab().url = url
                    currentPageHost = extractHostName(url)
                    if (!omniboxInput.hasFocus()) {
                        omniboxInput.setText(url)
                    }
                    updateLockIcon(url)
                }
                updateNavButtons()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                isLoading = false
                btnReload.text = "↻"
                progressBar.visibility = View.GONE

                val tab = currentTab()
                if (url != null && !url.startsWith("voltnet://") && url != "about:blank") {
                    tab.url = url
                    tab.title = view?.title?.takeIf { it.isNotBlank() } ?: extractHostName(url)
                    currentPageHost = extractHostName(url)
                    if (!omniboxInput.hasFocus()) {
                        omniboxInput.setText(url)
                    }
                    updateLockIcon(url)
                    addHistory(tab.title, url, tab.incognito)

                    // Inject cosmetic CSS to hide cookie popups and leftover ad containers
                    val cssJs = adBlock.buildCosmeticCss(currentPageHost)
                    if (cssJs != null) {
                        view?.evaluateJavascript(cssJs, null)
                    }
                }
                updateNavButtons()
                updateShieldBadge()
            }

            override fun onReceivedSslError(
                view: WebView?,
                handler: SslErrorHandler?,
                error: SslError?,
            ) {
                handler?.cancel()
                Toast.makeText(
                    this@MainActivity,
                    "Небезопасный SSL-сертификат — соединение остановлено",
                    Toast.LENGTH_LONG,
                ).show()
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                if (!title.isNullOrBlank() && !currentTab().url.startsWith("voltnet://")) {
                    currentTab().title = title
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) return
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fullscreenContainer.addView(
                    view,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    ),
                )
                fullscreenContainer.visibility = View.VISIBLE
                browserChrome.visibility = View.GONE
            }

            override fun onHideCustomView() {
                hideFullscreenVideo()
            }
        }

        wv.setDownloadListener { url, _, _, _, _ ->
            if (url.startsWith("http://") || url.startsWith("https://")) {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    startActivity(intent)
                } catch (_: Exception) {
                    Toast.makeText(this, "Не удалось открыть ссылку для загрузки", Toast.LENGTH_SHORT).show()
                }
            }
        }

        webViewHost.removeAllViews()
        webViewHost.addView(wv)
        webView = wv
    }

    private fun applyWebViewPerformanceSettings(s: WebSettings) {
        s.loadsImagesAutomatically = !prefs.blockImages
        s.blockNetworkImage = prefs.blockImages
        s.cacheMode = if (prefs.liteMode) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_DEFAULT
        s.userAgentString = if (prefs.desktopMode) {
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        } else {
            defaultUserAgent
        }
    }

    private fun handleCustomOrUnsafeUrl(url: String): Boolean {
        if (url == VoltNetUrls.NEWTAB || url == VoltNetUrls.ADTEST) {
            navigateTo(url)
            return true
        }
        val lower = url.lowercase()
        if (lower.startsWith("http://") || lower.startsWith("https://")) {
            return false // let native WebView load it directly!
        }
        // Handle external app deep links safely (e.g. tg://, mailto:, intent:) only with chooser guard
        if (lower.startsWith("mailto:") || lower.startsWith("tel:")) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            } catch (_: Exception) {
                // ignore
            }
        }
        // Block javascript:, file:, content:, data: top-level navigations
        return true
    }

    private fun setupListeners() {
        omniboxInput.setOnEditorActionListener { _, actionId, event ->
            val go = actionId == EditorInfo.IME_ACTION_GO ||
                actionId == EditorInfo.IME_ACTION_SEARCH ||
                actionId == EditorInfo.IME_ACTION_DONE ||
                (event != null && event.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (go) {
                val input = omniboxInput.text?.toString() ?: ""
                hideKeyboard()
                omniboxInput.clearFocus()
                val engine = findSearchEngine(prefs.searchEngineId)
                navigateTo(normalizeUserInput(input, engine))
                true
            } else {
                false
            }
        }

        omniboxInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                btnClearUrl.visibility = if (omniboxInput.hasFocus() && !s.isNullOrEmpty()) View.VISIBLE else View.GONE
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })

        omniboxInput.setOnFocusChangeListener { _, hasFocus ->
            btnClearUrl.visibility = if (hasFocus && !omniboxInput.text.isNullOrEmpty()) View.VISIBLE else View.GONE
            if (!hasFocus) {
                val url = currentTab().url
                omniboxInput.setText(if (url == VoltNetUrls.NEWTAB) "" else url)
            }
        }

        btnClearUrl.setOnClickListener { omniboxInput.setText("") }

        btnReload.setOnClickListener {
            val wv = webView ?: return@setOnClickListener
            if (isLoading) {
                wv.stopLoading()
                isLoading = false
                btnReload.text = "↻"
                progressBar.visibility = View.GONE
            } else {
                val tab = currentTab()
                if (tab.url.startsWith("voltnet://")) {
                    loadCurrentTab()
                } else {
                    tab.blockedHits.clear()
                    wv.reload()
                }
            }
        }

        btnShield.setOnClickListener { showShieldDialog() }
        btnBack.setOnClickListener { goBackInTab() }
        btnForward.setOnClickListener {
            val wv = webView ?: return@setOnClickListener
            if (wv.canGoForward()) wv.goForward()
        }
        btnHome.setOnClickListener { navigateTo(VoltNetUrls.NEWTAB) }
        btnTabs.setOnClickListener { showTabsDialog() }
        btnGamer.setOnClickListener {
            prefs.gamerMode = !prefs.gamerMode
            prefs.showFps = prefs.gamerMode
            applyTheme()
            updateFpsLoopState()
            if (currentTab().url == VoltNetUrls.NEWTAB) loadCurrentTab()
            Toast.makeText(
                this,
                if (prefs.gamerMode) "Геймерский режим GX включён" else "Геймерский режим выключен",
                Toast.LENGTH_SHORT,
            ).show()
        }
        btnMenu.setOnClickListener { showMenuDialog() }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (customView != null) {
                        hideFullscreenVideo()
                        return
                    }
                    if (!goBackInTab()) {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            },
        )
    }

    private fun goBackInTab(): Boolean {
        val wv = webView ?: return false
        val tab = currentTab()
        if (tab.url == VoltNetUrls.NEWTAB) return false
        if (wv.canGoBack()) {
            wv.goBack()
            return true
        }
        navigateTo(VoltNetUrls.NEWTAB)
        return true
    }

    private fun hideFullscreenVideo() {
        val view = customView ?: return
        fullscreenContainer.removeView(view)
        fullscreenContainer.visibility = View.GONE
        browserChrome.visibility = View.VISIBLE
        customView = null
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
    }

    private fun navigateTo(url: String) {
        val tab = currentTab()
        tab.url = url
        tab.hibernated = false
        tab.savedState = null
        tab.blockedHits.clear()
        currentPageHost = extractHostName(url)
        loadCurrentTab()
    }

    private fun loadCurrentTab() {
        val wv = webView ?: return
        val tab = currentTab()
        val theme = findTheme(prefs.accentThemeId)
        val engine = findSearchEngine(prefs.searchEngineId)

        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, !tab.incognito)
        applyWebViewPerformanceSettings(wv.settings)

        when (tab.url) {
            VoltNetUrls.NEWTAB -> {
                tab.title = if (tab.incognito) "Инкогнито" else "Новая вкладка"
                currentPageHost = "voltnet://newtab"
                omniboxInput.setText("")
                updateLockIcon(VoltNetUrls.NEWTAB)
                val html = StartPageBuilder.buildNewTabHtml(
                    theme = theme,
                    engine = engine,
                    totals = totals,
                    bookmarks = bookmarks,
                    gamerMode = prefs.gamerMode,
                    liteMode = prefs.liteMode,
                    incognito = tab.incognito,
                )
                wv.loadDataWithBaseURL(VoltNetUrls.NEWTAB, html, "text/html", "UTF-8", null)
            }

            VoltNetUrls.ADTEST -> {
                tab.title = "Тест щита"
                currentPageHost = "demo.voltnet.local"
                omniboxInput.setText(VoltNetUrls.ADTEST)
                updateLockIcon(VoltNetUrls.ADTEST)
                val html = StartPageBuilder.buildAdTestHtml(theme, prefs.adblockEnabled)
                wv.loadDataWithBaseURL(VoltNetUrls.ADTEST, html, "text/html", "UTF-8", null)
            }

            else -> {
                currentPageHost = extractHostName(tab.url)
                omniboxInput.setText(tab.url)
                updateLockIcon(tab.url)
                val saved = tab.savedState
                if (saved != null) {
                    tab.hibernated = false
                    wv.restoreState(saved)
                    tab.savedState = null
                } else {
                    wv.loadUrl(tab.url)
                }
            }
        }
        updateNavButtons()
        updateShieldBadge()
        updateTabsButton()
    }

    private fun saveCurrentTabState() {
        val wv = webView ?: return
        val tab = currentTab()
        if (!tab.url.startsWith("voltnet://")) {
            val bundle = Bundle()
            wv.saveState(bundle)
            tab.savedState = bundle
            if (prefs.autoSleepTabs || prefs.liteMode) {
                tab.hibernated = true
            }
        }
    }

    private fun openNewTab(url: String, incognito: Boolean) {
        saveCurrentTabState()
        tabs.add(TabRecord(url = url, incognito = incognito))
        activeTabIndex = tabs.lastIndex
        applyTheme()
        loadCurrentTab()
    }

    private fun switchToTab(index: Int) {
        if (index == activeTabIndex || index !in tabs.indices) return
        saveCurrentTabState()
        activeTabIndex = index
        applyTheme()
        loadCurrentTab()
    }

    private fun closeTab(index: Int) {
        if (index !in tabs.indices) return
        if (tabs.size == 1) {
            tabs[0].url = VoltNetUrls.NEWTAB
            tabs[0].savedState = null
            tabs[0].blockedHits.clear()
            loadCurrentTab()
            return
        }
        tabs.removeAt(index)
        if (activeTabIndex >= tabs.size) activeTabIndex = tabs.lastIndex
        applyTheme()
        loadCurrentTab()
    }

    private fun hibernateBackgroundTabs() {
        var count = 0
        tabs.forEachIndexed { idx, tab ->
            if (idx != activeTabIndex && tab.savedState != null) {
                tab.hibernated = true
                count++
            }
        }
        webView?.clearCache(false)
        System.gc()
        Toast.makeText(
            this,
            "Память очищена · усыплено вкладок: $count",
            Toast.LENGTH_SHORT,
        ).show()
    }

    private fun recordBlockedHit(hit: BlockedHit) {
        val tab = currentTab()
        if (tab.blockedHits.size < 60) tab.blockedHits.add(hit)
        when (hit.category) {
            FilterCategory.ADS -> totals.ads++
            FilterCategory.TRACKERS -> totals.trackers++
            FilterCategory.POPUPS -> totals.popups++
            FilterCategory.MINERS -> totals.miners++
            FilterCategory.COOKIES -> totals.cookies++
        }
        totals.savedKb += hit.savedKb
        prefs.saveTotals(totals)
        updateShieldBadge()
    }

    private fun addHistory(title: String, url: String, incognito: Boolean) {
        if (incognito || url.startsWith("voltnet://")) return
        history.removeAll { it.url == url }
        history.add(0, HistoryEntry(title = title, url = url))
        if (history.size > 80) history.subList(80, history.size).clear()
        prefs.saveHistory(history)
    }

    private fun updateLockIcon(url: String) {
        val accent = Color.parseColor(activeAccentHex())
        when {
            url.startsWith("https://") -> {
                lockIcon.text = "🔒"
                lockIcon.setTextColor(Color.parseColor("#00FF88"))
            }
            url.startsWith("http://") -> {
                lockIcon.text = "⚠"
                lockIcon.setTextColor(Color.parseColor("#FFB800"))
            }
            else -> {
                lockIcon.text = "⚡"
                lockIcon.setTextColor(accent)
            }
        }
    }

    private fun updateNavButtons() {
        val wv = webView
        val canBack = wv?.canGoBack() == true || currentTab().url != VoltNetUrls.NEWTAB
        val canFwd = wv?.canGoForward() == true
        btnBack.alpha = if (canBack) 1f else 0.35f
        btnForward.alpha = if (canFwd) 1f else 0.35f
    }

    private fun updateShieldBadge() {
        val protected = adBlock.isHostProtected(currentPageHost)
        val count = currentTab().blockedHits.size
        btnShield.text = if (!protected) "🛡" else if (count > 0) "🛡$count" else "🛡"
        val strokeColor = if (protected) Color.parseColor(activeAccentHex()) else Color.parseColor("#475569")
        btnShield.setTextColor(strokeColor)
        btnShield.background = roundedBox("#141B2D", strokeColor, 10f)
    }

    private fun updateTabsButton() {
        btnTabs.text = "[${tabs.size}]"
    }

    private fun activeAccentHex(): String =
        if (currentTab().incognito) "#A855F7" else findTheme(prefs.accentThemeId).primaryHex

    private fun applyTheme() {
        val accent = Color.parseColor(activeAccentHex())
        val borderColor = Color.parseColor("#232F48")
        omniboxWrap.background = roundedBox("#07090F", borderColor, 12f)
        progressBar.progressTintList = ColorStateList.valueOf(accent)
        btnTabs.setTextColor(accent)
        btnGamer.setTextColor(if (prefs.gamerMode) accent else Color.parseColor("#8A97B2"))
        fpsHud.setTextColor(accent)
        fpsHud.background = roundedBox("#CC07090F", accent, 8f)
        updateShieldBadge()
        updateTabsButton()
        updateLockIcon(currentTab().url)
    }

    private fun roundedBox(fillHex: String, strokeHex: String, radiusDp: Float): GradientDrawable =
        roundedBox(fillHex, Color.parseColor(strokeHex), radiusDp)

    private fun roundedBox(fillHex: String, strokeColor: Int, radiusDp: Float): GradientDrawable {
        val d = GradientDrawable()
        d.setColor(Color.parseColor(fillHex))
        d.cornerRadius = radiusDp * resources.displayMetrics.density
        d.setStroke((1 * resources.displayMetrics.density).toInt().coerceAtLeast(1), strokeColor)
        return d
    }

    // ---------- REAL FPS METER ----------
    private fun updateFpsLoopState() {
        val wantFps = prefs.showFps && prefs.gamerMode
        if (wantFps && !fpsActive) {
            fpsActive = true
            fpsFrameCount = 0
            fpsLastWindowMs = SystemClock.uptimeMillis()
            fpsHud.visibility = View.VISIBLE
            Choreographer.getInstance().postFrameCallback(this)
        } else if (!wantFps && fpsActive) {
            fpsActive = false
            fpsHud.visibility = View.GONE
            Choreographer.getInstance().removeFrameCallback(this)
        } else if (!wantFps) {
            fpsHud.visibility = View.GONE
        }
    }

    override fun doFrame(frameTimeNanos: Long) {
        if (!fpsActive) return
        fpsFrameCount++
        val now = SystemClock.uptimeMillis()
        val elapsed = now - fpsLastWindowMs
        if (elapsed >= 500L) {
            val fps = ((fpsFrameCount * 1000L) / elapsed).toInt().coerceIn(1, 144)
            fpsHud.text = "$fps FPS"
            fpsFrameCount = 0
            fpsLastWindowMs = now
        }
        Choreographer.getInstance().postFrameCallback(this)
    }

    // ---------- DIALOGS ----------
    private fun showShieldDialog() {
        val host = currentPageHost
        val isSite = !host.startsWith("voltnet://") && host.isNotBlank()
        val container = makeDialogColumn()

        val status = TextView(this).apply {
            text = "Всего заблокировано: ${totals.totalBlocked} · Сэкономлено: ${String.format(java.util.Locale.US, "%.1f", totals.savedKb / 1024.0)} МБ"
            setTextColor(Color.parseColor(activeAccentHex()))
            textSize = 13f
            setPadding(0, 0, 0, dp(10))
        }
        container.addView(status)

        val masterCb = CheckBox(this).apply {
            text = "Блокировщик рекламы VoltNet"
            isChecked = prefs.adblockEnabled
            setTextColor(Color.WHITE)
            setOnCheckedChangeListener { _, checked ->
                prefs.adblockEnabled = checked
                updateShieldBadge()
            }
        }
        container.addView(masterCb)

        if (isSite) {
            val disabled = prefs.getDisabledHosts()
            val cleanHost = host.removePrefix("www.").lowercase()
            val siteCb = CheckBox(this).apply {
                text = "Защита для $cleanHost"
                isChecked = !disabled.contains(cleanHost)
                setTextColor(Color.parseColor("#CBD5E1"))
                setOnCheckedChangeListener { _, checked ->
                    val set = prefs.getDisabledHosts()
                    if (checked) set.remove(cleanHost) else set.add(cleanHost)
                    prefs.setDisabledHosts(set)
                    adBlock.refreshRules()
                    updateShieldBadge()
                }
            }
            container.addView(siteCb)
        }

        // Categories
        val catTitle = sectionLabel("КАТЕГОРИИ ФИЛЬТРОВ")
        container.addView(catTitle)
        FilterCategory.entries.forEach { cat ->
            val cb = CheckBox(this).apply {
                text = cat.label
                isChecked = prefs.isCategoryEnabled(cat)
                setTextColor(Color.parseColor("#CBD5E1"))
                setOnCheckedChangeListener { _, checked ->
                    prefs.setCategoryEnabled(cat, checked)
                }
            }
            container.addView(cb)
        }

        val imgCb = CheckBox(this).apply {
            text = "Блокировать картинки (экономия ОЗУ/трафика)"
            isChecked = prefs.blockImages
            setTextColor(Color.parseColor("#FFB800"))
            setOnCheckedChangeListener { _, checked ->
                prefs.blockImages = checked
                webView?.settings?.let { applyWebViewPerformanceSettings(it) }
            }
        }
        container.addView(imgCb)

        // Level buttons
        container.addView(sectionLabel("УРОВЕНЬ ЗАЩИТЫ"))
        val levelBtn = Button(this).apply {
            text = "Уровень: ${prefs.protectionLevel.label} (нажмите для смены)"
            setOnClickListener {
                val levels = ProtectionLevel.entries
                val next = levels[(levels.indexOf(prefs.protectionLevel) + 1) % levels.size]
                prefs.protectionLevel = next
                text = "Уровень: ${next.label} (нажмите для смены)"
            }
        }
        container.addView(levelBtn)

        // Blocked log on current tab
        val hits = currentTab().blockedHits
        container.addView(sectionLabel("ЗАБЛОКИРОВАНО НА ВКЛАДКЕ (${hits.size})"))
        if (hits.isEmpty()) {
            container.addView(mutedText("Пока ничего не заблокировано."))
        } else {
            hits.take(15).forEach { hit ->
                container.addView(mutedText("• ${hit.host} — ${hit.category.label}"))
            }
        }

        // Custom rule quick-add
        container.addView(sectionLabel("СВОЁ ПРАВИЛО (ДОМЕН)"))
        val ruleInput = EditText(this).apply {
            hint = "например: ads.example.com"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#64748B"))
        }
        container.addView(ruleInput)

        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("Щит VoltNet")
            .setView(wrapScroll(container))
            .setPositiveButton("Добавить и обновить") { _, _ ->
                val rule = ruleInput.text?.toString()?.trim().orEmpty()
                if (rule.isNotEmpty()) {
                    val rules = prefs.getCustomRules()
                    rules.add(rule)
                    prefs.setCustomRules(rules)
                    adBlock.refreshRules()
                }
                if (currentTab().url.startsWith("voltnet://")) loadCurrentTab() else webView?.reload()
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun showTabsDialog() {
        val items = tabs.mapIndexed { idx, t ->
            val prefix = when {
                idx == activeTabIndex -> "▶ "
                t.hibernated -> "💤 "
                else -> "   "
            }
            val inc = if (t.incognito) "[Инкогнито] " else ""
            "$prefix$inc${t.title.take(34)}"
        }.toTypedArray()

        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("Вкладки (${tabs.size})")
            .setItems(items) { _, which -> switchToTab(which) }
            .setPositiveButton("+ Вкладка") { _, _ -> openNewTab(VoltNetUrls.NEWTAB, false) }
            .setNeutralButton("+ Инкогнито") { _, _ -> openNewTab(VoltNetUrls.NEWTAB, true) }
            .setNegativeButton("Усыпить ОЗУ") { _, _ -> hibernateBackgroundTabs() }
            .show()
    }

    private fun showMenuDialog() {
        val tab = currentTab()
        val isBookmarked = bookmarks.any { it.url == tab.url }
        val options = arrayOf(
            if (isBookmarked) "Убрать из закладок" else "Добавить в закладки",
            "Закладки (${bookmarks.size})",
            "История (${history.size})",
            "Поисковик: ${findSearchEngine(prefs.searchEngineId).label}",
            "Неоновая тема: ${findTheme(prefs.accentThemeId).label}",
            "Режим 2 ГБ ОЗУ (Lite): ${if (prefs.liteMode) "ВКЛ" else "ВЫКЛ"}",
            "Геймерский режим GX: ${if (prefs.gamerMode) "ВКЛ" else "ВЫКЛ"}",
            "Версия для ПК: ${if (prefs.desktopMode) "ВКЛ" else "ВЫКЛ"}",
            "Закрыть текущую вкладку",
            "Тест блокировщика рекламы",
            "Очистить кэш и куки",
        )

        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("VoltNet Browser")
            .setItems(options) { _, which ->
                when (which) {
                    0 -> toggleBookmarkCurrent()
                    1 -> showBookmarksDialog()
                    2 -> showHistoryDialog()
                    3 -> showSearchEnginePicker()
                    4 -> showThemePicker()
                    5 -> {
                        prefs.liteMode = !prefs.liteMode
                        webView?.settings?.let { applyWebViewPerformanceSettings(it) }
                        if (currentTab().url == VoltNetUrls.NEWTAB) loadCurrentTab()
                        Toast.makeText(
                            this,
                            if (prefs.liteMode) "Режим 2 ГБ ОЗУ включён" else "Полный режим эффектов",
                            Toast.LENGTH_SHORT,
                        ).show()
                    }
                    6 -> {
                        prefs.gamerMode = !prefs.gamerMode
                        prefs.showFps = prefs.gamerMode
                        applyTheme()
                        updateFpsLoopState()
                        if (currentTab().url == VoltNetUrls.NEWTAB) loadCurrentTab()
                    }
                    7 -> {
                        prefs.desktopMode = !prefs.desktopMode
                        webView?.settings?.let { applyWebViewPerformanceSettings(it) }
                        if (!currentTab().url.startsWith("voltnet://")) webView?.reload()
                    }
                    8 -> closeTab(activeTabIndex)
                    9 -> navigateTo(VoltNetUrls.ADTEST)
                    10 -> {
                        webView?.clearCache(true)
                        webView?.clearFormData()
                        CookieManager.getInstance().removeAllCookies(null)
                        Toast.makeText(this, "Кэш и куки очищены", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun toggleBookmarkCurrent() {
        val tab = currentTab()
        if (tab.url == VoltNetUrls.NEWTAB) return
        val existing = bookmarks.indexOfFirst { it.url == tab.url }
        if (existing >= 0) {
            bookmarks.removeAt(existing)
            Toast.makeText(this, "Удалено из закладок", Toast.LENGTH_SHORT).show()
        } else {
            bookmarks.add(
                BookmarkEntry(
                    title = tab.title.take(28),
                    url = tab.url,
                    accent = activeAccentHex(),
                ),
            )
            Toast.makeText(this, "Добавлено в закладки", Toast.LENGTH_SHORT).show()
        }
        prefs.saveBookmarks(bookmarks)
    }

    private fun showBookmarksDialog() {
        val labels = bookmarks.map { "${it.title}\n${it.url}" }.toTypedArray()
        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("Закладки")
            .setItems(labels) { _, i -> navigateTo(bookmarks[i].url) }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun showHistoryDialog() {
        if (history.isEmpty()) {
            Toast.makeText(this, "История пуста", Toast.LENGTH_SHORT).show()
            return
        }
        val labels = history.map { "${it.title.take(36)}\n${it.url.take(48)}" }.toTypedArray()
        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("История")
            .setItems(labels) { _, i -> navigateTo(history[i].url) }
            .setNeutralButton("Очистить всё") { _, _ ->
                history.clear()
                prefs.saveHistory(history)
                Toast.makeText(this, "История очищена", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun showSearchEnginePicker() {
        val names = SEARCH_ENGINES.map { it.label }.toTypedArray()
        val currentIdx = SEARCH_ENGINES.indexOfFirst { it.id == prefs.searchEngineId }.coerceAtLeast(0)
        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("Поисковик по умолчанию")
            .setSingleChoiceItems(names, currentIdx) { dialog, which ->
                prefs.searchEngineId = SEARCH_ENGINES[which].id
                if (currentTab().url == VoltNetUrls.NEWTAB) loadCurrentTab()
                dialog.dismiss()
            }
            .setNegativeButton("Отмена", null)
            .show()
    }

    private fun showThemePicker() {
        val names = NEON_THEMES.map { it.label }.toTypedArray()
        val currentIdx = NEON_THEMES.indexOfFirst { it.id == prefs.accentThemeId }.coerceAtLeast(0)
        AlertDialog.Builder(this, R.style.VoltNetDialogTheme)
            .setTitle("Неоновая тема")
            .setSingleChoiceItems(names, currentIdx) { dialog, which ->
                prefs.accentThemeId = NEON_THEMES[which].id
                applyTheme()
                if (currentTab().url == VoltNetUrls.NEWTAB || currentTab().url == VoltNetUrls.ADTEST) {
                    loadCurrentTab()
                }
                dialog.dismiss()
            }
            .setNegativeButton("Отмена", null)
            .show()
    }

    // ---------- HELPERS ----------
    private fun makeDialogColumn(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(20), dp(12), dp(20), dp(8))
    }

    private fun wrapScroll(view: View): ScrollView = ScrollView(this).apply { addView(view) }

    private fun sectionLabel(text: String): TextView = TextView(this).apply {
        this.text = text
        textSize = 11f
        setTextColor(Color.parseColor(activeAccentHex()))
        setPadding(0, dp(12), 0, dp(4))
    }

    private fun mutedText(text: String): TextView = TextView(this).apply {
        this.text = text
        textSize = 12f
        setTextColor(Color.parseColor("#94A3B8"))
        setPadding(0, dp(2), 0, dp(2))
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun hideKeyboard() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.hideSoftInputFromWindow(omniboxInput.windowToken, 0)
    }

    // ---------- LIFECYCLE & LOW-RAM OPTIMIZATION ----------
    override fun onResume() {
        super.onResume()
        webView?.onResume()
        updateFpsLoopState()
    }

    override fun onPause() {
        super.onPause()
        webView?.onPause()
        if (fpsActive) {
            fpsActive = false
            Choreographer.getInstance().removeFrameCallback(this)
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND || level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            webView?.clearCache(false)
        }
    }

    override fun onDestroy() {
        if (fpsActive) {
            Choreographer.getInstance().removeFrameCallback(this)
        }
        webView?.let { wv ->
            webViewHost.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        webView = null
        super.onDestroy()
    }
}
