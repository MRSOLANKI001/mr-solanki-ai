# MR SOLANKI AI — Native Android Floating Bubble APK Starter

Aa folder ma **ready Android Studio (Kotlin)** project che je YouTube, WhatsApp, Instagram ke **koy pan app ni upar sachu floating `AI` bubble** batave che (Android `"Display over other apps"` permission sathe).

## Option 1: Android Studio vagar Cloud ma APK banavo ane Badha Mate Share Karo (Free GitHub Actions)

1. Aa app ne GitHub par push/sync karo (AI Studio toolbar ma GitHub option thi).
2. GitHub repo ma **Actions** tab kholo → **Build Android Floating AI APK** automatically run thase ane **`latest-apk`** Release ma **`MR-SOLANKI-AI.apk`** automatically upload thase!
3. **Badha users login vagar download kari shake** te mate GitHub repo → **Settings → General → Danger Zone → Change visibility → Public** karo (app ni `.env` secrets git ma nathi, etle Public safe che).
   - Direct download link: `https://github.com/MRSOLANKI001/mr-solanki-ai/releases/download/latest-apk/MR-SOLANKI-AI.apk`
   - Install guide share link: `<tamari-live-app-url>/?apk=1`
4. Jo repo **Private** rakhvi hoy to GitHub Actions → Artifacts mathi **`MR-SOLANKI-AI.apk`** download karine WhatsApp ke Google Drive par share karo.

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
- `app/src/main/java/com/mrsolankiai/overlay/FestivalThemeManager.kt` — automatic festival calendar (2025–2028) + dynamic Home Screen launcher icon switching (`<activity-alias>`) across 7 built-in festival vector icons (Default, Diwali, Navratri, Uttarayan, Holi, Christmas, Tricolor)
- `app/src/main/java/com/mrsolankiai/overlay/OverlayService.kt` — draggable festival-themed `AI` bubble + expandable mini AI panel over other apps

## Important Note

- Android 13–15 ma background ma bubble bandh na thay te mate persistent notification (`MR SOLANKI AI is floating`) jaruri che — notification ma **Stop** button thi game tyare bandh kari shakay.
- Installed APK ma 7 festival launcher icons built-in che ane date pramane automatically switch thay che (reinstall vagar). Koy navo extra icon future ma add karvo hoy to GitHub Actions thi APK farithi build karvo padse.
- Play Store par upload karva mate `release` APK signing ane Google Play Foreground Service / Overlay policy declaration complete karvu padse.
