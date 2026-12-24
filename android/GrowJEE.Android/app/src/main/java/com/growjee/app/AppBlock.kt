package com.growjee.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.graphics.drawable.toBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class AppInfo(val pkg: String, val label: String)

/** Every app with a launcher icon, except GrowJEE itself. Needs the <queries> entry in the manifest. */
fun loadLaunchableApps(ctx: Context): List<AppInfo> {
    val pm = ctx.packageManager
    val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(i, 0).map { AppInfo(it.activityInfo.packageName, it.loadLabel(pm).toString()) }
        .filter { it.pkg != ctx.packageName }.distinctBy { it.pkg }.sortedBy { it.label.lowercase() }
}

fun appLabelOf(ctx: Context, pkg: String): String = try {
    val pm = ctx.packageManager; pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
} catch (_: Exception) { pkg }

/** Normalises what a person types or a browser shows into a bare host: no scheme, no www, no path. */
fun hostOf(raw: String): String? {
    var t = raw.trim().lowercase()
    if (t.isEmpty() || t.contains(' ')) return null
    t = t.removePrefix("https://").removePrefix("http://").removePrefix("www.")
    t = t.substringBefore('/').substringBefore('?').substringBefore('#').substringBefore(':')
    return if (t.contains('.') && !t.startsWith(".") && !t.endsWith(".")) t else null
}

@Composable
private fun AppIcon(pkg: String, size: Int = 36) {
    val ctx = LocalContext.current
    val bmp = remember(pkg) { try { ctx.packageManager.getApplicationIcon(pkg).toBitmap(96, 96).asImageBitmap() } catch (_: Exception) { null } }
    if (bmp != null) Image(bmp, null, Modifier.size(size.dp).clip(RoundedCornerShape(8.dp)))
    else Box(Modifier.size(size.dp).clip(RoundedCornerShape(8.dp)).clickable(enabled = false) {})
}

// ───────────────────────── Cards shown on the Blocker page ─────────────────────────
@Composable
fun AppsAndSitesCards(locked: Boolean) {
    val ctx = LocalContext.current
    val cfg = Cfg.get(ctx)
    var picker by remember { mutableStateOf(false) }
    var site by remember { mutableStateOf("") }
    var siteErr by remember { mutableStateOf<String?>(null) }

    if (picker) AppPickerSheet(cfg, locked) { picker = false }

    GlassCard(Modifier.fillMaxWidth()) {
        GText("Apps to block", 16f, C.Main, FontWeight.SemiBold)
        GText("Pick any installed app. It's closed and replaced by a Back-to-study screen whenever blocking is active.", 12f, C.Muted)
        if (cfg.blockedApps.isEmpty()) GText("Nothing chosen yet.", 12.5f, C.Dim, modifier = Modifier.padding(top = 10.dp))
        cfg.blockedApps.toList().sortedBy { appLabelOf(ctx, it).lowercase() }.forEach { pkg ->
            Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                AppIcon(pkg)
                GText(appLabelOf(ctx, pkg), 14f, C.Main, FontWeight.SemiBold, Modifier.weight(1f).padding(horizontal = 12.dp), maxLines = 1)
                GText("✕", 18f, if (locked) C.Dim else C.Rose, modifier = Modifier.clickable(enabled = !locked) { cfg.setBlockedApp(pkg, false) }.padding(6.dp))
            }
        }
        GhostButton("＋  Choose apps", { picker = true }, Modifier.fillMaxWidth().padding(top = 14.dp))
    }

    GlassCard(Modifier.fillMaxWidth()) {
        GText("Websites to block", 16f, C.Main, FontWeight.SemiBold)
        GText("Works in Chrome, Brave, Edge, Firefox, Samsung Internet, Opera and DuckDuckGo. Subdomains are included.", 12f, C.Muted)
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = site, onValueChange = { site = it; siteErr = null }, singleLine = true, placeholder = { Text("reddit.com") },
                modifier = Modifier.weight(1f), colors = fieldColors(), shape = RoundedCornerShape(4.dp)
            )
            PrimaryButton("Block", {
                val h = hostOf(site)
                if (h == null) siteErr = "Enter a site like reddit.com" else { cfg.addBlockedSite(h); site = "" }
            }, Modifier.padding(start = 10.dp), enabled = !locked)
        }
        siteErr?.let { GText(it, 12f, C.Rose, modifier = Modifier.padding(top = 6.dp)) }
        cfg.blockedSites.toList().sorted().forEach { d ->
            Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                GText(d, 13.5f, C.Main, FontWeight.Medium, Modifier.weight(1f), mono = true)
                GText("✕", 18f, if (locked) C.Dim else C.Rose, modifier = Modifier.clickable(enabled = !locked) { cfg.removeBlockedSite(d) }.padding(6.dp))
            }
        }
        GText("Reads the address bar, so it can't see sites inside other apps' built-in browsers, and some browsers hide the bar while scrolling.", 11.5f, C.Dim, modifier = Modifier.padding(top = 12.dp))
    }
}

@Composable
private fun AppPickerSheet(cfg: Cfg, locked: Boolean, onClose: () -> Unit) {
    val ctx = LocalContext.current
    var apps by remember { mutableStateOf<List<AppInfo>?>(null) }
    var q by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { apps = withContext(Dispatchers.Default) { loadLaunchableApps(ctx) } }
    GlassSheet(onClose) {
        GText("Choose apps to block", 20f, C.Main, FontWeight.SemiBold, Modifier.padding(bottom = 12.dp))
        OutlinedTextField(value = q, onValueChange = { q = it }, singleLine = true, label = { Text("Search apps") }, modifier = Modifier.fillMaxWidth(), colors = fieldColors(), shape = RoundedCornerShape(4.dp))
        val list = apps
        if (list == null) GText("Loading apps…", 13f, C.Muted, modifier = Modifier.padding(vertical = 20.dp))
        else {
            val shown = list.filter { q.isBlank() || it.label.contains(q, ignoreCase = true) }
            LazyColumn(Modifier.fillMaxWidth().height(430.dp).padding(top = 8.dp)) {
                items(shown, key = { it.pkg }) { a ->
                    val on = a.pkg in cfg.blockedApps
                    Row(Modifier.fillMaxWidth().clickable(enabled = !locked || !on) { cfg.setBlockedApp(a.pkg, !on) }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        AppIcon(a.pkg, 38)
                        GText(a.label, 14.5f, C.Main, FontWeight.Medium, Modifier.weight(1f).padding(horizontal = 12.dp), maxLines = 1)
                        Switch(
                            checked = on, onCheckedChange = { cfg.setBlockedApp(a.pkg, it) }, enabled = !locked || !on,
                            colors = SwitchDefaults.colors(checkedThumbColor = C.Ink, checkedTrackColor = C.Cyan, uncheckedThumbColor = C.Muted, uncheckedTrackColor = Color.White.copy(alpha = 0.12f), uncheckedBorderColor = Color.Transparent)
                        )
                    }
                }
            }
        }
        PrimaryButton("Done", onClose, Modifier.fillMaxWidth().padding(top = 12.dp))
    }
}

// ───────────────────────── Full-screen "blocked" page ─────────────────────────
class BlockedActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { GrowTheme { BlockedScreen(intent.getStringExtra("label").orEmpty(), intent.getStringExtra("kind").orEmpty(), onHome = { goHome() }, onOpen = { openApp() }) } }
    }

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); recreate() }

    private fun goHome() {
        startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finishAndRemoveTask()
    }

    private fun openApp() {
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        finishAndRemoveTask()
    }
}

private val LINES = listOf("Future you is watching.", "One more block. Then you can look.", "This is the rep that counts.", "Boring now, ranked later.", "The leaderboard resets Monday. Your focus doesn't.")

@Composable
private fun BlockedScreen(label: String, kind: String, onHome: () -> Unit, onOpen: () -> Unit) {
    val ctx = LocalContext.current
    val cfg = remember { Cfg.get(ctx) }
    val t = cfg.timer
    val running = t != null && !t.isBreak && t.endMs > System.currentTimeMillis()
    val now = rememberNow(running)
    val line = remember { LINES.random() }
    val pop = remember { Animatable(0f) }
    LaunchedEffect(Unit) { pop.animateTo(1f, spring(0.55f, 120f)) }
    val pulse by rememberInfiniteTransition(label = "pulse").animateFloat(0.92f, 1.08f, infiniteRepeatable(tween(1400, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "p")
    BackHandler { onHome() }
    GlassBackground {
        Column(Modifier.fillMaxSize().statusBarsPadding().padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Box(Modifier.size(180.dp).graphicsLayer { scaleX = pop.value; scaleY = pop.value; alpha = pop.value }, contentAlignment = Alignment.Center) {
                Canvas(Modifier.size(180.dp).graphicsLayer { scaleX = pulse; scaleY = pulse }) {
                    drawCircle(C.Rose.copy(alpha = 0.18f), size.minDimension / 2)
                    drawCircle(C.Rose, size.minDimension / 2 - 6f, style = Stroke(5f))
                    drawLine(C.Rose, androidx.compose.ui.geometry.Offset(size.width * .3f, size.height * .7f), androidx.compose.ui.geometry.Offset(size.width * .7f, size.height * .3f), 6f)
                }
            }
            GText("// BLOCKED", 11f, C.Rose, FontWeight.Bold, Modifier.padding(top = 18.dp), mono = true)
            GlitchText(label.ifBlank { "This app" }, 26f, C.Main, calm = false)
            GText(if (kind == "site") "is blocked while you study" else "is blocked while you study", 13f, C.Muted, modifier = Modifier.padding(top = 4.dp))
            if (running && t != null) {
                GText(mmss(t.endMs - now), 44f, C.Cyan, FontWeight.SemiBold, Modifier.padding(top = 22.dp))
                GText("FOCUS RUN LEFT", 10f, C.Muted, mono = true)
            }
            GText(line, 14f, C.Main, align = TextAlign.Center, modifier = Modifier.padding(top = 22.dp))
            PrimaryButton("Back to study", onHome, Modifier.fillMaxWidth().padding(top = 28.dp))
            GhostButton("Open GrowJEE", onOpen, Modifier.fillMaxWidth().padding(top = 10.dp))
        }
    }
}
