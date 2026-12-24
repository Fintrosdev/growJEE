package com.growjee.app

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast

/**
 * Detects the Reels / Shorts screens of a few apps and sends you back.
 *
 * It only runs inside the listed packages (see res/xml/blocker_config.xml), only looks at view ids and
 * tab labels, and never stores or sends anything. Detection relies on those apps' internal layouts, so an
 * app update can break it; turn on "Log screen ids" in the Blocker page to see what the app exposes.
 */
class ReelsBlockerService : AccessibilityService() {
    private var lastScan = 0L
    private var lastBlock = 0L
    private var lastToast = 0L
    private var lastScreen = 0L
    private var strikes = 0
    private val main = Handler(Looper.getMainLooper())

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return
        val cfg = Cfg.get(this)
        if (!cfg.blockingActive()) return
        val now = SystemClock.elapsedRealtime()

        // 1) Whole apps the user chose
        if (pkg in cfg.blockedApps) {
            if (now - lastScreen > 900) { lastScreen = now; showBlockedScreen(appLabelOf(this, pkg), "app") }
            return
        }
        // 2) Websites in a browser's address bar
        if (cfg.blockedSites.isNotEmpty() && BROWSER_URL_IDS.containsKey(pkg)) {
            if (now - lastScan < 350) return
            lastScan = now
            val root = rootInActiveWindow ?: return
            if (root.packageName?.toString() != pkg) return
            for (id in BROWSER_URL_IDS.getValue(pkg)) {
                val text = root.findAccessibilityNodeInfosByViewId(id).firstNotNullOfOrNull { it.text?.toString() } ?: continue
                val host = hostOf(text) ?: continue
                val hit = cfg.blockedSites.firstOrNull { host == it || host.endsWith(".$it") }
                if (hit != null) { showBlockedScreen(hit, "site"); return }
            }
            return
        }
        // 3) Reels / Shorts inside a few apps
        val platform = platformOf(pkg) ?: return
        if (platform !in cfg.platforms) return
        if (now - lastScan < 250) return          // content-changed events are very chatty
        lastScan = now

        if (platform == "tiktok") { block(whole = true); return }

        val root = rootInActiveWindow ?: return
        if (root.packageName?.toString() != pkg) return
        val budget = intArrayOf(600)
        val hit = scan(root, platform, budget, cfg.debugLog)
        if (hit != null) {
            if (cfg.debugLog) Log.d(TAG, "BLOCK $platform via $hit")
            block(whole = false)
        }
    }

    /** Home first (so the blocked app leaves the screen), then our full-screen "back to study" page. */
    private fun showBlockedScreen(label: String, kind: String) {
        Cfg.get(this).countBlock()
        performGlobalAction(GLOBAL_ACTION_HOME)
        main.postDelayed({
            try {
                startActivity(
                    Intent(this, BlockedActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION)
                        .putExtra("label", label).putExtra("kind", kind)
                )
            } catch (_: Exception) { /* user stays on the home screen, which is still a block */ }
        }, 160)
    }

    /** Returns what matched (for logging), or null. */
    private fun scan(node: AccessibilityNodeInfo?, platform: String, budget: IntArray, debug: Boolean): String? {
        if (node == null || budget[0]-- <= 0) return null
        val id = node.viewIdResourceName.orEmpty()
        if (debug && id.isNotEmpty()) Log.d(TAG, "$platform id=$id sel=${node.isSelected} desc=${node.contentDescription}")

        val idMatch = when (platform) {
            "instagram" -> ID_INSTAGRAM.any { id.contains(it) }
            "youtube" -> ID_YOUTUBE.any { id.contains(it) }
            else -> false
        }
        if (idMatch) return "id:$id"

        // The selected bottom tab labelled "Reels" / "Shorts".
        if (node.isSelected) {
            val label = (node.contentDescription ?: node.text)?.toString()?.trim()?.lowercase().orEmpty()
            val tab = when (platform) { "youtube" -> "shorts"; else -> "reels" }
            if (label == tab || label.startsWith("$tab,") || label.startsWith("$tab tab")) return "tab:$label"
        }

        for (i in 0 until node.childCount) scan(node.getChild(i), platform, budget, debug)?.let { return it }
        return null
    }

    private fun block(whole: Boolean) {
        val now = SystemClock.elapsedRealtime()
        strikes = if (now - lastBlock < 1500) strikes + 1 else 0
        lastBlock = now
        // First try Back. If the app keeps landing on the same screen, go Home.
        performGlobalAction(if (whole || strikes >= 2) GLOBAL_ACTION_HOME else GLOBAL_ACTION_BACK)
        Cfg.get(this).countBlock()
        if (now - lastToast > 4000) {
            lastToast = now
            main.post { Toast.makeText(applicationContext, "Blocked. Back to study.", Toast.LENGTH_SHORT).show() }
        }
    }

    override fun onInterrupt() {}

    companion object {
        private const val TAG = "GrowJEE-Blocker"
        private val ID_INSTAGRAM = listOf("clips_viewer", "clips_video_container", "reel_viewer", "clips_swipe")
        private val ID_YOUTUBE = listOf("reel_player", "shorts_player", "reel_recycler", "reel_watch")

        private val BROWSER_URL_IDS: Map<String, List<String>> = mapOf(
            "com.android.chrome" to listOf("com.android.chrome:id/url_bar"),
            "com.chrome.beta" to listOf("com.chrome.beta:id/url_bar"),
            "com.brave.browser" to listOf("com.brave.browser:id/url_bar"),
            "com.microsoft.emmx" to listOf("com.microsoft.emmx:id/url_bar"),
            "com.vivaldi.browser" to listOf("com.vivaldi.browser:id/url_bar"),
            "com.opera.browser" to listOf("com.opera.browser:id/url_field"),
            "com.sec.android.app.sbrowser" to listOf("com.sec.android.app.sbrowser:id/location_bar_edit_text"),
            "org.mozilla.firefox" to listOf("org.mozilla.firefox:id/mozac_browser_toolbar_url_view"),
            "com.duckduckgo.mobile.android" to listOf("com.duckduckgo.mobile.android:id/omnibarTextInput")
        )

        fun platformOf(pkg: String): String? = when (pkg) {
            "com.instagram.android" -> "instagram"
            "com.google.android.youtube" -> "youtube"
            "com.facebook.katana" -> "facebook"
            "com.zhiliaoapp.musically", "com.ss.android.ugc.trill" -> "tiktok"
            else -> null
        }

        fun isEnabled(ctx: Context): Boolean {
            val flat = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
            val me = ComponentName(ctx, ReelsBlockerService::class.java).flattenToString()
            return flat.split(':').any { it.equals(me, ignoreCase = true) }
        }
    }
}
