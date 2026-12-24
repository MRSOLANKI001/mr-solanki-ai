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
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var statusText: TextView
    private lateinit var toggleBubbleButton: Button
    private lateinit var webView: WebView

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
        FestivalThemeManager.applyLauncherIconForToday(this)
        val bgColor = Color.parseColor(festival.bgHex)
        val surfaceColor = Color.parseColor(festival.surfaceHex)
        val accentColor = Color.parseColor(festival.accentHex)
        val accentLightColor = Color.parseColor(festival.accentLightHex)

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

        statusText = TextView(this).apply {
            text = "MR SOLANKI AI"
            setTextColor(accentLightColor)
            textSize = 13f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }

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
        bar.addView(statusText)
        bar.addView(toggleBubbleButton)
        bar.addView(stopButton)

        // Full in-app WebView loading live MR SOLANKI AI
        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    val reqHost = request.origin.host.orEmpty().lowercase()
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (wantsAudio && hasMic && reqHost == AppConfig.APP_HOST) {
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
                    return handleExternalLaunch(uri)
                }
            }

            loadUrl(AppConfig.APP_URL)
        }

        root.addView(bar)
        root.addView(webView)
        setContentView(root)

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

        // Keep MR SOLANKI AI inside this WebView
        if ((scheme == "https" || scheme == "http") && host == AppConfig.APP_HOST) {
            return false
        }

        // Handle intent:// URLs natively, falling back to browser_fallback_url
        if (scheme == "intent") {
            return try {
                val parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                parsed.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(parsed)
                true
            } catch (_: Exception) {
                val fallback = uri.getQueryParameter("browser_fallback_url")
                if (!fallback.isNullOrBlank()) {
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

    private fun updateStatusUi() {
        val canOverlay = Settings.canDrawOverlays(this)
        statusText.text = if (canOverlay) {
            "Overlay Allowed · Ready"
        } else {
            "Tap Start to Allow Overlay"
        }
        toggleBubbleButton.text = if (canOverlay) "Show Floating AI" else "Allow & Start"
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
