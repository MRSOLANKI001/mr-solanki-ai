package com.mrsolankiai.overlay

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import java.util.Calendar
import java.util.Locale

data class FestivalVisual(
    val id: String,
    val name: String,
    val bgHex: String,
    val surfaceHex: String,
    val accentHex: String,
    val accentLightHex: String,
    val aliasName: String
)

object FestivalThemeManager {

    private const val PREFS_NAME = "mr_solanki_festival_prefs"
    private const val KEY_ACTIVE_ALIAS = "active_launcher_alias"

    private val ALL_ALIASES = listOf(
        "DefaultAlias",
        "DiwaliAlias",
        "NavratriAlias",
        "UttarayanAlias",
        "HoliAlias",
        "ChristmasAlias",
        "TricolorAlias"
    )

    private val THEMES = mapOf(
        "default" to FestivalVisual("default", "MR SOLANKI AI", "#060D1F", "#0B152C", "#D4AF37", "#F4DE96", "DefaultAlias"),
        "diwali" to FestivalVisual("diwali", "Diwali", "#14080E", "#24101B", "#F59E0B", "#FDE68A", "DiwaliAlias"),
        "navratri" to FestivalVisual("navratri", "Navratri", "#16091B", "#261030", "#F43F5E", "#FDE047", "NavratriAlias"),
        "uttarayan" to FestivalVisual("uttarayan", "Uttarayan", "#061427", "#0C2442", "#FB923C", "#FDE68A", "UttarayanAlias"),
        "holi" to FestivalVisual("holi", "Holi", "#150B24", "#23133A", "#EC4899", "#67E8F9", "HoliAlias"),
        "janmashtami" to FestivalVisual("janmashtami", "Janmashtami", "#041620", "#092A38", "#14B8A6", "#FDE68A", "UttarayanAlias"),
        "ganesh" to FestivalVisual("ganesh", "Ganesh Chaturthi", "#1A0B0A", "#2C1411", "#F97316", "#FED7AA", "DiwaliAlias"),
        "rakhi" to FestivalVisual("rakhi", "Raksha Bandhan", "#170B18", "#29142B", "#E879F9", "#FDE68A", "NavratriAlias"),
        "eid" to FestivalVisual("eid", "Eid Mubarak", "#041A14", "#0A2B22", "#10B981", "#FDE68A", "DefaultAlias"),
        "independence" to FestivalVisual("independence", "Independence Day", "#08141E", "#102436", "#FF9933", "#E2E8F0", "TricolorAlias"),
        "republic" to FestivalVisual("republic", "Republic Day", "#08141E", "#102436", "#FF9933", "#E2E8F0", "TricolorAlias"),
        "christmas" to FestivalVisual("christmas", "Christmas", "#071612", "#0F2922", "#EF4444", "#FDE68A", "ChristmasAlias"),
        "newyear" to FestivalVisual("newyear", "New Year", "#0A0B24", "#15183F", "#FACC15", "#FEF08A", "DiwaliAlias")
    )

    private data class DateWindow(val id: String, val start: String, val end: String)

    // Matches src/utils/festivalTheme.ts (2025–2028)
    private val LUNAR_WINDOWS = listOf(
        // 2025
        DateWindow("holi", "2025-03-13", "2025-03-15"),
        DateWindow("eid", "2025-03-30", "2025-04-01"),
        DateWindow("rakhi", "2025-08-08", "2025-08-10"),
        DateWindow("janmashtami", "2025-08-15", "2025-08-17"),
        DateWindow("ganesh", "2025-08-26", "2025-09-06"),
        DateWindow("navratri", "2025-09-21", "2025-10-02"),
        DateWindow("diwali", "2025-10-18", "2025-10-24"),
        // 2026
        DateWindow("holi", "2026-03-03", "2026-03-05"),
        DateWindow("eid", "2026-03-19", "2026-03-21"),
        DateWindow("rakhi", "2026-08-27", "2026-08-29"),
        DateWindow("janmashtami", "2026-09-03", "2026-09-05"),
        DateWindow("ganesh", "2026-09-13", "2026-09-24"),
        DateWindow("navratri", "2026-10-10", "2026-10-20"),
        DateWindow("diwali", "2026-11-06", "2026-11-12"),
        // 2027
        DateWindow("eid", "2027-03-09", "2027-03-11"),
        DateWindow("holi", "2027-03-21", "2027-03-23"),
        DateWindow("rakhi", "2027-08-16", "2027-08-18"),
        DateWindow("janmashtami", "2027-08-24", "2027-08-26"),
        DateWindow("ganesh", "2027-09-03", "2027-09-14"),
        DateWindow("navratri", "2027-09-29", "2027-10-09"),
        DateWindow("diwali", "2027-10-27", "2027-11-02"),
        // 2028
        DateWindow("eid", "2028-02-26", "2028-02-28"),
        DateWindow("holi", "2028-03-10", "2028-03-12"),
        DateWindow("rakhi", "2028-08-04", "2028-08-06"),
        DateWindow("janmashtami", "2028-08-11", "2028-08-13"),
        DateWindow("ganesh", "2028-08-22", "2028-09-02"),
        DateWindow("navratri", "2028-09-18", "2028-09-28"),
        DateWindow("diwali", "2028-10-15", "2028-10-21")
    )

    fun detectActiveFestivalId(calendar: Calendar = Calendar.getInstance()): String {
        val year = calendar.get(Calendar.YEAR)
        val month = calendar.get(Calendar.MONTH) + 1
        val day = calendar.get(Calendar.DAY_OF_MONTH)
        val iso = String.format(Locale.US, "%04d-%02d-%02d", year, month, day)

        for (win in LUNAR_WINDOWS) {
            if (iso >= win.start && iso <= win.end) {
                return win.id
            }
        }

        val mmdd = iso.substring(5)
        return when {
            mmdd >= "12-20" && mmdd <= "12-26" -> "christmas"
            mmdd >= "12-30" || mmdd <= "01-03" -> "newyear"
            mmdd >= "01-12" && mmdd <= "01-15" -> "uttarayan"
            mmdd >= "01-24" && mmdd <= "01-27" -> "republic"
            mmdd >= "08-13" && mmdd <= "08-16" -> "independence"
            else -> "default"
        }
    }

    fun getActiveFestival(calendar: Calendar = Calendar.getInstance()): FestivalVisual {
        val id = detectActiveFestivalId(calendar)
        return THEMES[id] ?: THEMES.getValue("default")
    }

    fun getActiveFestivalMipmapRes(calendar: Calendar = Calendar.getInstance()): Int {
        return when (getActiveFestival(calendar).aliasName) {
            "DiwaliAlias" -> R.mipmap.ic_launcher_diwali
            "NavratriAlias" -> R.mipmap.ic_launcher_navratri
            "UttarayanAlias" -> R.mipmap.ic_launcher_uttarayan
            "HoliAlias" -> R.mipmap.ic_launcher_holi
            "ChristmasAlias" -> R.mipmap.ic_launcher_christmas
            "TricolorAlias" -> R.mipmap.ic_launcher_tricolor
            else -> R.mipmap.ic_launcher_default
        }
    }

    /**
     * Switches the installed APK's Home Screen launcher icon among the 7 bundled
     * <activity-alias> entries using PackageManager without reinstalling.
     * Always enables the target alias FIRST before disabling others so the launcher icon never vanishes.
     */
    fun applyLauncherIconForToday(context: Context) {
        try {
            val active = getActiveFestival()
            val targetAlias = active.aliasName
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val currentAlias = prefs.getString(KEY_ACTIVE_ALIAS, "DefaultAlias")
            if (currentAlias == targetAlias) {
                return
            }

            val pm = context.packageManager
            val pkg = context.packageName

            // Step 1: Enable the target alias first
            pm.setComponentEnabledSetting(
                ComponentName(pkg, "$pkg.$targetAlias"),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            )

            // Step 2: Disable all other aliases
            for (alias in ALL_ALIASES) {
                if (alias != targetAlias) {
                    pm.setComponentEnabledSetting(
                        ComponentName(pkg, "$pkg.$alias"),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    )
                }
            }

            prefs.edit().putString(KEY_ACTIVE_ALIAS, targetAlias).apply()
        } catch (_: Exception) {
            // Ignore gracefully if the OEM launcher temporarily blocks alias updates
        }
    }
}
