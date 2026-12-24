# MR SOLANKI AI — Native Android Floating Bubble APK Starter

Aa folder ma **ready Android Studio (Kotlin)** project che je YouTube, WhatsApp, Instagram ke **koy pan app ni upar sachu floating `AI` bubble** batave che (Android `"Display over other apps"` permission sathe).

## Option 1: Android Studio vagar Cloud ma APK banavo (Free GitHub Actions)

1. Aa app ne GitHub par push/sync karo (AI Studio toolbar ma GitHub option thi).
2. GitHub repo ma **Actions** tab kholo → **Build Android Floating AI APK** automatically run thase (athva **Run workflow** dabavo).
3. Green tick aave etle niche **Artifacts** mathi **`mr-solanki-ai-floating-apk`** (`app-debug.apk`) download karine phone ma install karo!

## Option 2: Android Studio thi APK banavvani steps (Gujarati)

1. **Android Studio open karo** (free from `developer.android.com/studio`).
2. **Open** par click karine aa **`android-overlay-starter`** folder select karo.
3. Gradle sync thava do (pehli vaar 2–3 minute lagse).
4. **Live URL check karo:** `app/src/main/java/com/mrsolankiai/overlay/AppConfig.kt` kholo ane confirm karo ke `APP_URL` tamari latest published **MR SOLANKI AI** URL che.
5. Upar menu ma **Build → Build Bundle(s) / APK(s) → Build APK(s)** par click karo.
6. Ready thayelo `app-debug.apk` tamara Android phone ma transfer karine install karo.
7. App kholo ane **Allow & Start** par tap karo:
   - **Microphone** permission → **Allow**
   - **Notifications** permission → **Allow** (bubble active rakhva mate)
   - **Display over other apps** → **MR SOLANKI AI** ni toggle **ON** karo
8. Have screen par **golden `AI` floating bubble** dekhashe! YouTube ke WhatsApp kholsho to pan **AI bubble upar j rahesho** — tap karine voice/chat thi seedhu vat kari shakso.

## Files

- `app/src/main/AndroidManifest.xml` — `SYSTEM_ALERT_WINDOW`, `RECORD_AUDIO`, ane `FOREGROUND_SERVICE_SPECIAL_USE` permissions
- `app/src/main/java/com/mrsolankiai/overlay/AppConfig.kt` — live web app URL constant
- `app/src/main/java/com/mrsolankiai/overlay/MainActivity.kt` — permissions ask screen + in-app WebView
- `app/src/main/java/com/mrsolankiai/overlay/OverlayService.kt` — draggable golden `AI` bubble + expandable mini AI panel over other apps

## Important Note

- Android 13–15 ma background ma bubble bandh na thay te mate persistent notification (`MR SOLANKI AI is floating`) jaruri che — notification ma **Stop** button thi game tyare bandh kari shakay.
- Play Store par upload karva mate `release` APK signing ane Google Play Foreground Service / Overlay policy declaration complete karvu padse.
