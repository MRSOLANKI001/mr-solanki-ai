package com.mrsolankiai.overlay

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlin.math.abs

class OverlayService : Service() {

    private lateinit var windowManager: WindowManager
    private var bubbleView: View? = null
    private var panelView: View? = null
    private var miniWebView: WebView? = null
    private lateinit var bubbleParams: WindowManager.LayoutParams
    private lateinit var panelParams: WindowManager.LayoutParams
    private var isPanelOpen = false

    private var wakeListener: HelloWakeListener? = null
    private var isHelloMicEnabled = true

    override fun onCreate() {
        super.onCreate()
        FestivalThemeManager.applyLauncherIconForToday(this)
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val prefs = getSharedPreferences(AppConfig.PREFS_WAKE, Context.MODE_PRIVATE)
        isHelloMicEnabled = prefs.getBoolean(AppConfig.KEY_HELLO_MIC_ENABLED, true)
        startForegroundNotification()
        if (Settings.canDrawOverlays(this)) {
            createBubbleView()
            createPanelView()
            initHelloWakeListener()
        } else {
            stopSelf()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            AppConfig.ACTION_STOP_OVERLAY -> {
                stopSelf()
                return START_NOT_STICKY
            }
            AppConfig.ACTION_TOGGLE_WAKE_MIC -> {
                val prefs = getSharedPreferences(AppConfig.PREFS_WAKE, Context.MODE_PRIVATE)
                isHelloMicEnabled = intent.getBooleanExtra(
                    AppConfig.KEY_HELLO_MIC_ENABLED,
                    prefs.getBoolean(AppConfig.KEY_HELLO_MIC_ENABLED, true)
                )
                wakeListener?.setEnabled(isHelloMicEnabled)
                startForegroundNotification()
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun startForegroundNotification() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            AppConfig.NOTIFICATION_CHANNEL_ID,
            "Floating AI Bubble",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Keeps MR SOLANKI AI floating and listening for Hello while unlocked"
        }
        manager.createNotificationChannel(channel)

        val openAppIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, OverlayService::class.java).apply { action = AppConfig.ACTION_STOP_OVERLAY },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val hasMic = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        val bodyText = if (isHelloMicEnabled && hasMic) {
            "Say 'Hello' anytime while unlocked, or tap the golden bubble"
        } else {
            "Tap the golden AI bubble anytime over other apps"
        }

        val notification: Notification = NotificationCompat.Builder(this, AppConfig.NOTIFICATION_CHANNEL_ID)
            .setContentTitle(if (isHelloMicEnabled && hasMic) "MR SOLANKI AI · Hello Mic ON" else "MR SOLANKI AI is floating")
            .setContentText(bodyText)
            .setSmallIcon(R.drawable.ic_stat_solanki)
            .setContentIntent(openAppIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopIntent)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val fgType = if (hasMic) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            }
            startForeground(AppConfig.NOTIFICATION_ID, notification, fgType)
        } else {
            startForeground(AppConfig.NOTIFICATION_ID, notification)
        }
    }

    private fun initHelloWakeListener() {
        wakeListener?.destroy()
        wakeListener = HelloWakeListener(this) { commandAfterWake ->
            onHelloWakeDetected(commandAfterWake)
        }.apply {
            setEnabled(isHelloMicEnabled)
            start()
        }
    }

    private fun onHelloWakeDetected(commandAfterWake: String) {
        togglePanel(true)
        val web = miniWebView ?: return
        val escapedCmd = commandAfterWake
            .replace("\\", "\\\\")
            .replace("'", "\\'")
            .replace("\n", " ")
        if (escapedCmd.isNotEmpty()) {
            val js = """
                (function() {
                  var box = document.querySelector('textarea, input[aria-label^="Message input"]');
                  if (box) {
                    var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set
                      || Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
                    if (setter) setter.call(box, '$escapedCmd');
                    else box.value = '$escapedCmd';
                    box.dispatchEvent(new Event('input', { bubbles: true }));
                    setTimeout(function() {
                      var send = document.querySelector('button[aria-label="Send message"]');
                      if (send && !send.disabled) send.click();
                    }, 180);
                    return 'sent';
                  }
                  return 'no-box';
                })();
            """.trimIndent()
            web.evaluateJavascript(js, null)
        } else {
            val js = """
                (function() {
                  var mic = document.querySelector('button[aria-label^="Start voice input"]');
                  if (mic && !mic.disabled) { mic.click(); return 'mic'; }
                  return 'no-mic';
                })();
            """.trimIndent()
            web.evaluateJavascript(js) { result ->
                if (result == null || result.contains("no-mic")) {
                    web.loadUrl("${AppConfig.APP_URL}/?voice=1")
                }
            }
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun createBubbleView() {
        val size = dp(56)
        bubbleParams = WindowManager.LayoutParams(
            size,
            size,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = resources.displayMetrics.widthPixels - size - dp(12)
            y = (resources.displayMetrics.heightPixels * 0.55f).toInt()
        }

        val festival = FestivalThemeManager.getActiveFestival()
        val bubble = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(festival.surfaceHex))
                setStroke(dp(2), Color.parseColor(festival.accentHex))
            }
            elevation = dp(12).toFloat()
            clipToOutline = true
        }

        val bubbleIcon = ImageView(this).apply {
            setImageResource(FestivalThemeManager.getActiveFestivalMipmapRes())
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        bubble.addView(bubbleIcon)

        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false

        bubble.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = bubbleParams.x
                    initialY = bubbleParams.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (abs(dx) > 8 || abs(dy) > 8) moved = true
                    bubbleParams.x = (initialX + dx).coerceIn(
                        0,
                        resources.displayMetrics.widthPixels - size
                    )
                    bubbleParams.y = (initialY + dy).coerceIn(
                        dp(24),
                        resources.displayMetrics.heightPixels - size - dp(40)
                    )
                    windowManager.updateViewLayout(bubble, bubbleParams)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) togglePanel()
                    true
                }
                else -> false
            }
        }

        bubbleView = bubble
        windowManager.addView(bubble, bubbleParams)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createPanelView() {
        val width = (resources.displayMetrics.widthPixels * 0.88f).toInt().coerceAtMost(dp(340))
        val height = (resources.displayMetrics.heightPixels * 0.56f).toInt().coerceAtMost(dp(480))

        panelParams = WindowManager.LayoutParams(
            width,
            height,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.END
            x = dp(12)
            y = dp(76)
        }

        val festival = FestivalThemeManager.getActiveFestival()
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                setColor(Color.parseColor(festival.surfaceHex))
                setStroke(dp(1), Color.parseColor(festival.accentHex))
                cornerRadius = dp(16).toFloat()
            }
            clipToOutline = true
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor(festival.bgHex))
            setPadding(dp(12), dp(8), dp(8), dp(8))
        }

        val panelLogo = ImageView(this).apply {
            setImageResource(FestivalThemeManager.getActiveFestivalMipmapRes())
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = LinearLayout.LayoutParams(dp(22), dp(22)).apply {
                rightMargin = dp(8)
            }
            background = GradientDrawable().apply {
                setColor(Color.parseColor(festival.surfaceHex))
                setStroke(dp(1), Color.parseColor(festival.accentHex))
                cornerRadius = dp(6).toFloat()
            }
            clipToOutline = true
        }

        val title = TextView(this).apply {
            text = if (festival.id == "default") "MR SOLANKI AI" else "MR SOLANKI AI · ${festival.name}"
            setTextColor(Color.parseColor(festival.accentLightHex))
            textSize = 12.5f
            paint.isFakeBoldText = true
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

        val minBtn = TextView(this).apply {
            text = "  –  "
            setTextColor(Color.parseColor("#CBD5E1"))
            textSize = 16f
            setPadding(dp(8), dp(4), dp(8), dp(4))
            setOnClickListener { togglePanel(false) }
        }

        val closeBtn = TextView(this).apply {
            text = "  ×  "
            setTextColor(Color.parseColor("#FCA5A5"))
            textSize = 16f
            setPadding(dp(8), dp(4), dp(8), dp(4))
            setOnClickListener { stopSelf() }
        }

        header.addView(panelLogo)
        header.addView(title)
        header.addView(minBtn)
        header.addView(closeBtn)

        val webWrap = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val retryOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor(festival.bgHex))
            setPadding(dp(20), dp(20), dp(20), dp(20))
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            val msg = TextView(this@OverlayService).apply {
                text = "Offline — Tap to Retry"
                setTextColor(Color.parseColor(festival.accentLightHex))
                textSize = 13f
                gravity = Gravity.CENTER
            }
            addView(msg)
            setOnClickListener {
                visibility = View.GONE
                miniWebView?.loadUrl(AppConfig.APP_URL)
            }
        }

        val web = WebView(this).apply {
            setBackgroundColor(Color.parseColor(festival.bgHex))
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
                        this@OverlayService,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (wantsAudio && hasMic && reqScheme == "https" && reqHost == AppConfig.APP_HOST) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        request.deny()
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    return launchOutsideOverlay(uri)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        retryOverlay.visibility = View.GONE
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        retryOverlay.visibility = View.VISIBLE
                    }
                }
            }

            loadUrl(AppConfig.APP_URL)
        }

        miniWebView = web
        webWrap.addView(web)
        webWrap.addView(retryOverlay)
        container.addView(header)
        container.addView(webWrap)

        panelView = container
    }

    private fun togglePanel(forceOpen: Boolean? = null) {
        val next = forceOpen ?: !isPanelOpen
        if (next == isPanelOpen) return
        isPanelOpen = next
        val panel = panelView ?: return
        if (isPanelOpen) {
            wakeListener?.setPausedForPanel(true)
            try {
                windowManager.addView(panel, panelParams)
            } catch (_: IllegalStateException) {
            }
            bubbleView?.visibility = View.GONE
        } else {
            try {
                windowManager.removeView(panel)
            } catch (_: IllegalArgumentException) {
            }
            bubbleView?.visibility = View.VISIBLE
            wakeListener?.setPausedForPanel(false)
        }
    }

    private fun launchOutsideOverlay(uri: Uri): Boolean {
        val scheme = uri.scheme.orEmpty().lowercase()
        val host = uri.host.orEmpty().lowercase()
        val openInBrowser = uri.getQueryParameter("open_browser") == "1"
        if (!openInBrowser && (scheme == "https" || scheme == "http") && host == AppConfig.APP_HOST) {
            return false
        }
        // Collapse panel back to the golden bubble so user immediately sees Chrome/YouTube/WhatsApp
        togglePanel(false)
        if (openInBrowser && (scheme == "https" || scheme == "http")) {
            val builder = uri.buildUpon().clearQuery()
            for (name in uri.queryParameterNames) {
                if (name != "open_browser") {
                    for (value in uri.getQueryParameters(name)) {
                        builder.appendQueryParameter(name, value)
                    }
                }
            }
            return try {
                startActivity(
                    Intent(Intent.ACTION_VIEW, builder.build()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                true
            } catch (_: ActivityNotFoundException) {
                true
            }
        }
        return try {
            val intent = if (scheme == "intent") {
                Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                    component = null
                    selector = null
                }
            } else {
                Intent(Intent.ACTION_VIEW, uri)
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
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

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        wakeListener?.destroy()
        wakeListener = null
        try {
            panelView?.let { if (it.isAttachedToWindow) windowManager.removeView(it) }
        } catch (_: Exception) {
        }
        try {
            bubbleView?.let { if (it.isAttachedToWindow) windowManager.removeView(it) }
        } catch (_: Exception) {
        }
        miniWebView?.destroy()
        miniWebView = null
        super.onDestroy()
    }
}
