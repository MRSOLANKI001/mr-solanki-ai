package com.mrsolankiai.overlay

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var statusText: TextView
    private lateinit var toggleBubbleButton: Button
    private lateinit var webView: WebView
    private lateinit var offlineOverlay: LinearLayout
    private lateinit var activeFestivalName: String

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var autoRetryUsed = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private val autoRetryRunnable = Runnable {
        if (!isFinishing && !isDestroyed) {
            webView.loadUrl(AppConfig.APP_URL)
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode == RESULT_OK) {
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        } else {
            callback.onReceiveValue(null)
        }
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        updateStatusUi()
    }

    private val overlaySettingsLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        updateStatusUi()
        if (Settings.canDrawOverlays(this)) {
            startFloatingBubbleService()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val festival = FestivalThemeManager.getActiveFestival()
        activeFestivalName = festival.name
        FestivalThemeManager.applyLauncherIconForToday(this)
        val bgColor = Color.parseColor(festival.bgHex)
        val surfaceColor = Color.parseColor(festival.surfaceHex)
        val accentColor = Color.parseColor(festival.accentHex)
        val accentLightColor = Color.parseColor(festival.accentLightHex)

        @Suppress("DEPRECATION")
        run {
            window.statusBarColor = surfaceColor
            window.navigationBarColor = bgColor
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bgColor)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Top compact permission + floating bubble control bar
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(surfaceColor)
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }

        val titleStack = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val brandTitle = TextView(this).apply {
            text = "MR SOLANKI AI"
            setTextColor(accentLightColor)
            textSize = 13.5f
            paint.isFakeBoldText = true
            maxLines = 1
        }

        statusText = TextView(this).apply {
            text = "Tap Start to Allow Overlay"
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 10.5f
            maxLines = 1
        }

        titleStack.addView(brandTitle)
        titleStack.addView(statusText)

        toggleBubbleButton = Button(this).apply {
            text = "Start Side AI"
            isAllCaps = false
            setTextColor(bgColor)
            textSize = 12f
            setPadding(dp(14), dp(8), dp(14), dp(8))
            background = GradientDrawable().apply {
                setColor(accentColor)
                cornerRadius = dp(10).toFloat()
            }
            setOnClickListener {
                ensurePermissionsAndStartBubble()
            }
        }

        val stopButton = Button(this).apply {
            text = "Stop"
            isAllCaps = false
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 12f
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = GradientDrawable().apply {
                setColor(bgColor)
                setStroke(dp(1), accentColor)
                cornerRadius = dp(10).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                leftMargin = dp(6)
            }
            setOnClickListener {
                stopService(Intent(this@MainActivity, OverlayService::class.java))
                Toast.makeText(this@MainActivity, "Floating AI stopped", Toast.LENGTH_SHORT).show()
            }
        }

        val logoIcon = ImageView(this).apply {
            setImageResource(FestivalThemeManager.getActiveFestivalMipmapRes())
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34)).apply {
                rightMargin = dp(10)
            }
            background = GradientDrawable().apply {
                setColor(bgColor)
                setStroke(dp(1), accentColor)
                cornerRadius = dp(9).toFloat()
            }
            clipToOutline = true
        }

        bar.addView(logoIcon)
        bar.addView(titleStack)
        bar.addView(toggleBubbleButton)
        bar.addView(stopButton)

        // Compact Always-On "Hello" Mic toggle strip (auto-pauses when screen is locked)
        val wakePrefs = getSharedPreferences(AppConfig.PREFS_WAKE, MODE_PRIVATE)
        var helloMicOn = wakePrefs.getBoolean(AppConfig.KEY_HELLO_MIC_ENABLED, true)

        val helloBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(bgColor)
            setPadding(dp(12), dp(6), dp(12), dp(6))
        }

        val helloLabel = TextView(this).apply {
            text = if (helloMicOn) {
                "Always \"Hello\" Mic: ON · Ready while unlocked"
            } else {
                "Always \"Hello\" Mic: OFF"
            }
            setTextColor(if (helloMicOn) accentLightColor else Color.parseColor("#94A3B8"))
            textSize = 11f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val helloToggleBtn = Button(this).apply {
            text = if (helloMicOn) "Turn OFF" else "Turn ON"
            isAllCaps = false
            textSize = 11f
            setTextColor(if (helloMicOn) bgColor else accentLightColor)
            setPadding(dp(12), dp(4), dp(12), dp(4))
            minHeight = 0
            minimumHeight = 0
            background = GradientDrawable().apply {
                setColor(if (helloMicOn) accentColor else surfaceColor)
                setStroke(dp(1), accentColor)
                cornerRadius = dp(8).toFloat()
            }
            setOnClickListener {
                helloMicOn = !helloMicOn
                wakePrefs.edit().putBoolean(AppConfig.KEY_HELLO_MIC_ENABLED, helloMicOn).apply()
                helloLabel.text = if (helloMicOn) {
                    "Always \"Hello\" Mic: ON · Ready while unlocked"
                } else {
                    "Always \"Hello\" Mic: OFF"
                }
                helloLabel.setTextColor(if (helloMicOn) accentLightColor else Color.parseColor("#94A3B8"))
                text = if (helloMicOn) "Turn OFF" else "Turn ON"
                setTextColor(if (helloMicOn) bgColor else accentLightColor)
                background = GradientDrawable().apply {
                    setColor(if (helloMicOn) accentColor else surfaceColor)
                    setStroke(dp(1), accentColor)
                    cornerRadius = dp(8).toFloat()
                }
                if (Settings.canDrawOverlays(this@MainActivity)) {
                    val toggleIntent = Intent(this@MainActivity, OverlayService::class.java).apply {
                        action = AppConfig.ACTION_TOGGLE_WAKE_MIC
                        putExtra(AppConfig.KEY_HELLO_MIC_ENABLED, helloMicOn)
                    }
                    ContextCompat.startForegroundService(this@MainActivity, toggleIntent)
                }
                Toast.makeText(
                    this@MainActivity,
                    if (helloMicOn) "Always \"Hello\" Mic ON (active when unlocked)" else "Always \"Hello\" Mic OFF",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }

        helloBar.addView(helloLabel)
        helloBar.addView(helloToggleBtn)

        // Content stack holding WebView + resilient dark-navy offline retry overlay
        val webContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        // Full in-app WebView loading live MR SOLANKI AI
        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(bgColor)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.setSupportMultipleWindows(false)
            settings.javaScriptCanOpenWindowsAutomatically = false

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    val reqScheme = request.origin.scheme.orEmpty().lowercase()
                    val reqHost = request.origin.host.orEmpty().lowercase()
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (wantsAudio && hasMic && reqScheme == "https" && reqHost == AppConfig.APP_HOST) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        request.deny()
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                            }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileUploadCallback?.onReceiveValue(null)
                        fileUploadCallback = null
                        Toast.makeText(
                            this@MainActivity,
                            "Unable to open file picker",
                            Toast.LENGTH_SHORT
                        ).show()
                        false
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    return handleExternalLaunch(uri)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        autoRetryUsed = false
                        mainHandler.removeCallbacks(autoRetryRunnable)
                        offlineOverlay.visibility = View.GONE
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    // Shield third-party/ad subresource errors — only react if the main app frame fails
                    if (request?.isForMainFrame == true) {
                        offlineOverlay.visibility = View.VISIBLE
                        if (!autoRetryUsed) {
                            autoRetryUsed = true
                            mainHandler.removeCallbacks(autoRetryRunnable)
                            mainHandler.postDelayed(autoRetryRunnable, 2500L)
                        }
                    }
                }
            }

            loadUrl(AppConfig.APP_URL)
        }

        offlineOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(bgColor)
            setPadding(dp(28), dp(28), dp(28), dp(28))
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )

            val iconView = ImageView(this@MainActivity).apply {
                setImageResource(FestivalThemeManager.getActiveFestivalMipmapRes())
                scaleType = ImageView.ScaleType.CENTER_CROP
                layoutParams = LinearLayout.LayoutParams(dp(72), dp(72)).apply {
                    bottomMargin = dp(16)
                }
                background = GradientDrawable().apply {
                    setColor(surfaceColor)
                    setStroke(dp(1), accentColor)
                    cornerRadius = dp(18).toFloat()
                }
                clipToOutline = true
            }

            val heading = TextView(this@MainActivity).apply {
                text = "Reconnecting to MR SOLANKI AI"
                setTextColor(accentLightColor)
                textSize = 17f
                paint.isFakeBoldText = true
                gravity = Gravity.CENTER
            }

            val subtitle = TextView(this@MainActivity).apply {
                text = "Internet connection seems slow or offline. We will auto-retry or tap below."
                setTextColor(Color.parseColor("#CBD5E1"))
                textSize = 13f
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply {
                    topMargin = dp(8)
                    bottomMargin = dp(20)
                }
            }

            val retryBtn = Button(this@MainActivity).apply {
                text = "Retry Now"
                isAllCaps = false
                setTextColor(bgColor)
                textSize = 13f
                setPadding(dp(24), dp(12), dp(24), dp(12))
                background = GradientDrawable().apply {
                    setColor(accentColor)
                    cornerRadius = dp(12).toFloat()
                }
                setOnClickListener {
                    offlineOverlay.visibility = View.GONE
                    webView.loadUrl(AppConfig.APP_URL)
                }
            }

            addView(iconView)
            addView(heading)
            addView(subtitle)
            addView(retryBtn)
        }

        webContainer.addView(webView)
        webContainer.addView(offlineOverlay)

        root.addView(bar)
        root.addView(helloBar)
        root.addView(webContainer)
        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        requestRuntimePermissions()
        updateStatusUi()
    }

    override fun onResume() {
        super.onResume()
        FestivalThemeManager.applyLauncherIconForToday(this)
        updateStatusUi()
    }

    private fun requestRuntimePermissions() {
        val needed = mutableListOf<String>()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }

    private fun ensurePermissionsAndStartBubble() {
        requestRuntimePermissions()
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(
                this,
                "Please allow 'Display over other apps' to keep AI on top of YouTube/WhatsApp",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            overlaySettingsLauncher.launch(intent)
            return
        }
        startFloatingBubbleService()
    }

    private fun startFloatingBubbleService() {
        val serviceIntent = Intent(this, OverlayService::class.java)
        ContextCompat.startForegroundService(this, serviceIntent)
        Toast.makeText(
            this,
            "Floating AI active! Open YouTube or WhatsApp now.",
            Toast.LENGTH_SHORT
        ).show()
    }

    private fun handleExternalLaunch(uri: Uri): Boolean {
        val scheme = uri.scheme.orEmpty().lowercase()
        val host = uri.host.orEmpty().lowercase()

        val openInBrowser = uri.getQueryParameter("open_browser") == "1"

        // Keep MR SOLANKI AI inside this WebView unless explicitly handing off to Chrome (e.g. Owner Sign-In)
        if (!openInBrowser && (scheme == "https" || scheme == "http") && host == AppConfig.APP_HOST) {
            return false
        }

        if (openInBrowser && (scheme == "https" || scheme == "http")) {
            val cleanUri = stripOpenBrowserParam(uri)
            return try {
                startActivity(
                    Intent(Intent.ACTION_VIEW, cleanUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                true
            } catch (_: ActivityNotFoundException) {
                Toast.makeText(this, "No browser found to open link.", Toast.LENGTH_SHORT).show()
                true
            }
        }

        // Handle intent:// URLs safely (strip component/selector to prevent Intent Redirection)
        if (scheme == "intent") {
            return try {
                val parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(parsed)
                true
            } catch (_: Exception) {
                val fallback = uri.getQueryParameter("browser_fallback_url")
                if (!fallback.isNullOrBlank() &&
                    (fallback.startsWith("https://", ignoreCase = true) ||
                        fallback.startsWith("http://", ignoreCase = true))
                ) {
                    try {
                        startActivity(
                            Intent(Intent.ACTION_VIEW, Uri.parse(fallback))
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        )
                    } catch (_: ActivityNotFoundException) {
                    }
                }
                true
            }
        }

        // Launch external apps (YouTube, WhatsApp, Maps, tel:, sms:, mailto:) while bubble stays on top
        return try {
            startActivity(
                Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
            true
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "No app found to open this link.", Toast.LENGTH_SHORT).show()
            true
        }
    }

    private fun stripOpenBrowserParam(uri: Uri): Uri {
        val builder = uri.buildUpon().clearQuery()
        for (name in uri.queryParameterNames) {
            if (name != "open_browser") {
                for (value in uri.getQueryParameters(name)) {
                    builder.appendQueryParameter(name, value)
                }
            }
        }
        return builder.build()
    }

    private fun updateStatusUi() {
        val canOverlay = Settings.canDrawOverlays(this)
        val festivalTag = if (activeFestivalName == "MR SOLANKI AI") "" else " · $activeFestivalName"
        statusText.text = if (canOverlay) {
            "Overlay Ready$festivalTag · v${AppConfig.APP_VERSION}"
        } else {
            "Tap Start for Bubble$festivalTag"
        }
        toggleBubbleButton.text = if (canOverlay) "Show Floating AI" else "Allow & Start"
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        mainHandler.removeCallbacks(autoRetryRunnable)
        fileUploadCallback?.onReceiveValue(null)
        fileUploadCallback = null
        webView.destroy()
        super.onDestroy()
    }
}
