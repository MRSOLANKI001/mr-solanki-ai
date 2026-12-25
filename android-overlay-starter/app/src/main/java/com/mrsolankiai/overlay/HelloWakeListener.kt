package com.mrsolankiai.overlay

import android.Manifest
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import java.util.Locale

/**
 * Always-on background "Hello" wake-word listener for the Android overlay APK.
 * Automatically listens ONLY while the device screen is unlocked & interactive,
 * pauses when the screen locks or while the floating AI panel is active (so it
 * never conflicts with the WebView microphone), and resumes on unlock/minimize.
 */
class HelloWakeListener(
    private val context: Context,
    private val onWakeTriggered: (commandAfterWake: String) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var speechRecognizer: SpeechRecognizer? = null
    private var isEnabled = true
    private var isPausedForPanel = false
    private var isListening = false
    private var isDestroyed = false
    private var lastTriggerAtMs = 0L
    private var receiverRegistered = false

    private val wakePhrases = listOf(
        "hello mr solanki ai",
        "hello mr solanki",
        "hey mr solanki ai",
        "hey mr solanki",
        "hello solanki",
        "hey solanki",
        "mr solanki ai",
        "mr solanki",
        "hello",
        "helo",
        "hallo",
        "હેલો",
        "હેલ્લો",
        "हेलो"
    )

    private val restartRunnable = Runnable {
        startListeningIfAllowed()
    }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    stopRecognizerInternal()
                }
                Intent.ACTION_USER_PRESENT -> {
                    scheduleRestart(400L)
                }
            }
        }
    }

    fun start() {
        if (isDestroyed) return
        if (!receiverRegistered) {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_USER_PRESENT)
            }
            ContextCompat.registerReceiver(
                context,
                screenReceiver,
                filter,
                ContextCompat.RECEIVER_NOT_EXPORTED
            )
            receiverRegistered = true
        }
        scheduleRestart(300L)
    }

    fun setEnabled(enabled: Boolean) {
        isEnabled = enabled
        if (enabled) {
            scheduleRestart(250L)
        } else {
            stopRecognizerInternal()
        }
    }

    fun setPausedForPanel(paused: Boolean) {
        isPausedForPanel = paused
        if (paused) {
            stopRecognizerInternal()
        } else {
            scheduleRestart(500L)
        }
    }

    fun destroy() {
        isDestroyed = true
        mainHandler.removeCallbacksAndMessages(null)
        stopRecognizerInternal()
        if (receiverRegistered) {
            try {
                context.unregisterReceiver(screenReceiver)
            } catch (_: IllegalArgumentException) {
            }
            receiverRegistered = false
        }
    }

    private fun isPhoneUnlocked(): Boolean {
        val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (power != null && !power.isInteractive) return false
        val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (keyguard != null && keyguard.isKeyguardLocked) return false
        return true
    }

    private fun hasMicPermission(): Boolean =
        ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

    private fun scheduleRestart(delayMs: Long) {
        if (isDestroyed || !isEnabled || isPausedForPanel) return
        mainHandler.removeCallbacks(restartRunnable)
        mainHandler.postDelayed(restartRunnable, delayMs)
    }

    private fun ensureRecognizer(): SpeechRecognizer? {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) return null
        if (speechRecognizer == null) {
            try {
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
                    setRecognitionListener(listener)
                }
            } catch (_: Exception) {
                return null
            }
        }
        return speechRecognizer
    }

    private fun startListeningIfAllowed() {
        if (isDestroyed || !isEnabled || isPausedForPanel || isListening) return
        if (!hasMicPermission() || !isPhoneUnlocked()) return

        mainHandler.post {
            if (isDestroyed || !isEnabled || isPausedForPanel || isListening) return@post
            val recognizer = ensureRecognizer() ?: return@post
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                )
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "en-IN")
                putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
            }
            try {
                isListening = true
                recognizer.startListening(intent)
            } catch (_: Exception) {
                isListening = false
                scheduleRestart(1800L)
            }
        }
    }

    private fun stopRecognizerInternal() {
        mainHandler.removeCallbacks(restartRunnable)
        mainHandler.post {
            isListening = false
            try {
                speechRecognizer?.cancel()
            } catch (_: Exception) {
            }
            try {
                speechRecognizer?.destroy()
            } catch (_: Exception) {
            }
            speechRecognizer = null
        }
    }

    private fun inspectTranscripts(candidates: List<String>?) {
        if (candidates.isNullOrEmpty()) return
        val now = System.currentTimeMillis()
        if (now - lastTriggerAtMs < 2500L) return

        for (raw in candidates) {
            val cleaned = raw.trim()
            if (cleaned.isEmpty()) continue
            val lower = cleaned.lowercase(Locale.ROOT)
            for (phrase in wakePhrases) {
                val idx = lower.indexOf(phrase)
                if (idx >= 0) {
                    val beforeOk = idx == 0 || !lower[idx - 1].isLetterOrDigit()
                    val endIdx = idx + phrase.length
                    val afterOk = endIdx >= lower.length || !lower[endIdx].isLetterOrDigit()
                    if (beforeOk && afterOk) {
                        lastTriggerAtMs = now
                        val trailing = cleaned
                            .substring(endIdx.coerceAtMost(cleaned.length))
                            .trim(' ', ',', '.', '!', '?', ':', ';', '-')
                        stopRecognizerInternal()
                        mainHandler.post {
                            onWakeTriggered(trailing)
                        }
                        return
                    }
                }
            }
        }
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {
            isListening = false
        }

        override fun onError(error: Int) {
            isListening = false
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                return
            }
            val delay = when (error) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> 400L
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY,
                SpeechRecognizer.ERROR_AUDIO -> 1600L
                else -> 2500L
            }
            scheduleRestart(delay)
        }

        override fun onResults(results: Bundle?) {
            isListening = false
            val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            inspectTranscripts(matches)
            scheduleRestart(450L)
        }

        override fun onPartialResults(partialResults: Bundle?) {
            val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            inspectTranscripts(matches)
        }

        override fun onEvent(eventType: Int, params: Bundle?) {}
    }
}
