package com.mrsolankiai.overlay

import android.net.Uri

object AppConfig {
    // Replace with your custom published domain if it changes later.
    const val APP_URL = "https://mr-solanki-ai-869239682438.asia-southeast1.run.app"

    val APP_HOST: String
        get() = Uri.parse(APP_URL).host.orEmpty().lowercase()

    const val APP_VERSION = "2.0.0"
    const val NOTIFICATION_CHANNEL_ID = "mr_solanki_overlay_channel"
    const val NOTIFICATION_ID = 1001
    const val ACTION_STOP_OVERLAY = "com.mrsolankiai.overlay.STOP"
}
