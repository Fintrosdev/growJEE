package com.growjee.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.format.DateTimeFormatter
import java.util.Locale

private val GOLD = Color(0xFFFFD25C)
private val SILVER = Color(0xFFC9D3E6)
private val BRONZE = Color(0xFFE0955A)
private val DAY_FMT = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH)

fun fmtHm(min: Int): String = if (min >= 60) "${min / 60}h ${"%02d".format(min % 60)}m" else "${min}m"

@Composable
fun SquadsScreen(vm: AppVm, onAccount: () -> Unit) {
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(vm.session != null) { if (vm.session != null) vm.refreshSquads() }
    BackHandler(enabled = openId != null) { openId = null }
    val open = vm.squads.firstOrNull { it.id == openId }

    AnimatedContent(
        targetState = open?.id,
        transitionSpec = {
            if (targetState != null) (slideInHorizontally(tween(320, easing = FastOutSlowInEasing)) { it / 3 } + fadeIn(tween(280))) togetherWith (slideOutHorizontally(tween(220)) { -it / 5 } + fadeOut(tween(160)))
            else (slideInHorizontally(tween(320, easing = FastOutSlowInEasing)) { -it / 3 } + fadeIn(tween(280))) togetherWith (slideOutHorizontally(tween(220)) { it / 5 } + fadeOut(tween(160)))
        },
        label = "squad"
    ) { id ->
        val sq = vm.squads.firstOrNull { it.id == id }
        if (sq == null) SquadList(vm, onAccount, onOpen = { openId = it })
        else SquadDetail(vm, sq, onBack = { openId = null })
    }
}

// ───────────────────────── List ─────────────────────────
@Composable
private fun SquadList(vm: AppVm, onAccount: () -> Unit, onOpen: (String) -> Unit) {
    var create by remember { mutableStateOf(false) }
    var join by remember { mutableStateOf(false) }
    var rename by remember { mutableStateOf(false) }
    if (create) NameSheet("Create a squad", "Squad name", "Create", false, { create = false }) { vm.createSquad(it) }
    if (join) NameSheet("Join with a code", "6-character invite code", "Join", true, { join = false }) { vm.joinSquad(it) }
    if (rename) NameSheet("Your leaderboard name", "Display name", "Save", false, { rename = false }, initial = vm.displayName) { vm.saveDisplayName(it) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 120.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { PageHeader("Squads", "Focus with friends. Every squad has a weekly leaderboard, Monday to Sunday, ranked by focus time.") }
        if (vm.session == null) {
            item {
                GlassCard(Modifier.fillMaxWidth().reveal(1)) {
                    GText("Sign in to join squads", 17f, C.Main, FontWeight.SemiBold)
                    GText("Squads use your GrowJEE account so friends can see your focus minutes. Nothing else from your study data is shared.", 12.5f, C.Muted, modifier = Modifier.padding(top = 6.dp))
                    PrimaryButton("Sign in", onAccount, Modifier.fillMaxWidth().padding(top = 14.dp))
                }
            }
            return@LazyColumn
        }
        item {
            Row(Modifier.fillMaxWidth().reveal(1), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                PrimaryButton("＋  Create squad", { create = true }, Modifier.weight(1f))
                GhostButton("Join with code", { join = true }, Modifier.weight(1f))
            }
        }
        item {
            GlassCard(Modifier.fillMaxWidth().reveal(2), onClick = { rename = true }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        GText("SHOWN ON LEADERBOARDS AS", 9.5f, C.Muted, mono = true)
                        GText(vm.displayName.ifBlank { vm.email.substringBefore('@').ifBlank { "You" } }, 15f, C.Main, FontWeight.SemiBold)
                    }
                    GText("EDIT", 10.5f, C.Cyan, FontWeight.Bold, mono = true)
                }
            }
        }
        if (vm.squads.isEmpty() && !vm.squadsLoading) item {
            GlassCard(Modifier.fillMaxWidth().reveal(3)) {
                GText("No squads yet", 16f, C.Main, FontWeight.SemiBold)
                GText("Create one and send the invite code to your friends, or join theirs. Up to 30 people per squad.", 12.5f, C.Muted, modifier = Modifier.padding(top = 4.dp))
            }
        }
        vm.squads.forEachIndexed { i, s ->
            item(key = s.id) {
                GlassCard(Modifier.fillMaxWidth().reveal(3 + i), onClick = { onOpen(s.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            GText(s.name, 17f, C.Main, FontWeight.SemiBold, maxLines = 1)
                            GText("${s.members} member${if (s.members == 1) "" else "s"}${if (s.isOwner) " · you own this" else ""}", 12f, C.Muted)
                        }
                        Badge(s.code, C.Cyan)
                        GText("›", 22f, C.Dim, modifier = Modifier.padding(start = 10.dp))
                    }
                }
            }
        }
    }
}

// ───────────────────────── Detail: weekly leaderboard ─────────────────────────
@Composable
private fun SquadDetail(vm: AppVm, sq: Squad, onBack: () -> Unit) {
    val ctx = LocalContext.current
    var offset by rememberSaveable(sq.id) { mutableStateOf(0) }
    var board by remember(sq.id) { mutableStateOf<Board?>(null) }
    var winners by remember(sq.id) { mutableStateOf<List<Winner>>(emptyList()) }
    var confirmLeave by remember { mutableStateOf(false) }
    var copied by remember { mutableStateOf(false) }

    LaunchedEffect(sq.id, offset) {
        while (true) {
            vm.loadBoard(sq.id, offset)?.let { board = it }
            if (offset != 0) break          // past weeks never change
            delay(45_000)
        }
    }
    LaunchedEffect(sq.id) { winners = vm.loadWinners(sq.id) }

    if (confirmLeave) AlertDialog(
        onDismissRequest = { confirmLeave = false }, containerColor = C.Sheet,
        title = { Text("Leave ${sq.name}?", color = C.Main) },
        text = { Text("You'll drop off its leaderboard. You can rejoin with the invite code.", color = C.Muted) },
        confirmButton = { TextButton({ confirmLeave = false; vm.leaveSquad(sq.id); onBack() }) { Text("Leave", color = C.Rose) } },
        dismissButton = { TextButton({ confirmLeave = false }) { Text("Cancel", color = C.Muted) } }
    )

    val b = board
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 120.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth().reveal(0), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(40.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.08f)).clickable(onClick = onBack), contentAlignment = Alignment.Center) { GText("‹", 22f, C.Main) }
                Column(Modifier.weight(1f).padding(start = 14.dp)) {
                    GText(sq.name, 22f, C.Main, FontWeight.SemiBold, maxLines = 1)
                    GText("${sq.members} member${if (sq.members == 1) "" else "s"} · weekly focus ranking", 11.5f, C.Muted)
                }
            }
        }
        // week switcher
        item {
            Row(Modifier.fillMaxWidth().reveal(1), verticalAlignment = Alignment.CenterVertically) {
                GhostButton("◀", { offset -= 1 })
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    GText(when (offset) { 0 -> "THIS WEEK"; -1 -> "LAST WEEK"; else -> "${-offset} WEEKS AGO" }, 10f, C.Cyan, FontWeight.Bold, mono = true)
                    GText(b?.let { "${it.weekStart.format(DAY_FMT)} – ${it.weekEnd.format(DAY_FMT)}" } ?: "…", 14f, C.Main, FontWeight.SemiBold)
                }
                Box(Modifier.graphicsLayer { alpha = if (offset < 0) 1f else 0.25f }) { GhostButton("▶", { if (offset < 0) offset += 1 }) }
            }
        }
        if (b == null) {
            item { GlassCard(Modifier.fillMaxWidth()) { GText("Loading leaderboard…", 13f, C.Muted) } }
        } else {
            val max = (b.rows.maxOfOrNull { it.minutes } ?: 0).coerceAtLeast(1)
            val total = b.rows.sumOf { it.minutes }
            item {
                GlassCard(Modifier.fillMaxWidth().reveal(2)) {
                    val lead = b.rows.firstOrNull()
                    if (lead == null || lead.minutes == 0) {
                        GText("No focus time logged this week yet", 16f, C.Main, FontWeight.SemiBold)
                        GText("Start a focus timer and take the lead.", 12.5f, C.Muted, modifier = Modifier.padding(top = 4.dp))
                    } else {
                        GText(if (offset == 0) "// CURRENT LEADER" else "// WEEK CHAMPION", 10f, GOLD, FontWeight.Medium, mono = true)
                        Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            GText("♛", 28f, GOLD, modifier = Modifier.padding(end = 10.dp))
                            Column {
                                GText(lead.name + if (lead.me) " (you)" else "", 20f, Color.White, FontWeight.SemiBold, maxLines = 1)
                                GText("${fmtHm(lead.minutes)} focused · squad total ${fmtHm(total)}", 12f, C.Muted)
                            }
                        }
                    }
                }
            }
            if (b.rows.any { it.minutes > 0 }) item { Box(Modifier.reveal(3)) { Podium(b.rows.take(3), max) } }
            item {
                GlassCard(Modifier.fillMaxWidth().reveal(4)) {
                    GText("Ranking", 16f, C.Main, FontWeight.SemiBold)
                    b.rows.forEachIndexed { i, e -> RankRow(i + 1, e, max, b, i) }
                }
            }
        }
        if (winners.isNotEmpty()) item {
            GlassCard(Modifier.fillMaxWidth().reveal(5)) {
                GText("Hall of fame", 16f, C.Main, FontWeight.SemiBold)
                GText("Winner of each past week", 11.5f, C.Muted)
                winners.forEach { w -> ListRow(w.name, "Week of ${w.weekStart.format(DAY_FMT)}", fmtHm(w.minutes), GOLD, GOLD) }
            }
        }
        item {
            GlassCard(Modifier.fillMaxWidth().reveal(6)) {
                GText("INVITE FRIENDS", 10f, C.Muted, mono = true)
                GText(sq.code, 34f, C.Cyan, FontWeight.Bold, Modifier.padding(vertical = 6.dp), mono = true, display = false)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PrimaryButton("Share", {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, "Join my GrowJEE focus squad \"${sq.name}\". Open the app → Squads → Join with code → ${sq.code}")
                        }
                        ctx.startActivity(Intent.createChooser(send, "Invite to ${sq.name}").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }, Modifier.weight(1f))
                    GhostButton(if (copied) "Copied" else "Copy code", {
                        (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("squad code", sq.code)); copied = true
                    }, Modifier.weight(1f))
                }
                GhostButton("Leave squad", { confirmLeave = true }, Modifier.fillMaxWidth().padding(top = 10.dp), C.Rose)
            }
        }
    }
}

@Composable
private fun Podium(top: List<Entry>, max: Int) {
    // visual order: 2nd, 1st, 3rd
    val slots = listOf(1, 0, 2).mapNotNull { i -> top.getOrNull(i)?.let { i to it } }
    GlassCard(Modifier.fillMaxWidth(), padding = 16.dp) {
        Row(Modifier.fillMaxWidth().height(210.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Bottom) {
            slots.forEach { (rank, e) ->
                val tint = when (rank) { 0 -> GOLD; 1 -> SILVER; else -> BRONZE }
                var go by remember { mutableStateOf(false) }
                LaunchedEffect(Unit) { delay(250L + rank * 160L); go = true }
                val h by animateFloatAsState(if (go) (0.28f + 0.72f * e.minutes / max) else 0f, androidx.compose.animation.core.spring(0.65f, 90f), label = "pod")
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    GText(fmtHm(e.minutes), 11f, tint, FontWeight.Bold, mono = true)
                    GText(e.name, 12.5f, if (e.me) C.Cyan else C.Main, FontWeight.SemiBold, maxLines = 1, align = TextAlign.Center, modifier = Modifier.padding(vertical = 4.dp))
                    Box(
                        Modifier.fillMaxWidth().height((130 * h).dp.coerceAtLeast(2.dp)).clip(RoundedCornerShape(topStart = 6.dp, topEnd = 6.dp))
                            .background(Brush.verticalGradient(listOf(tint.copy(alpha = 0.9f), tint.copy(alpha = 0.18f))))
                            .border(1.dp, tint.copy(alpha = 0.6f), RoundedCornerShape(topStart = 6.dp, topEnd = 6.dp)),
                        contentAlignment = Alignment.TopCenter
                    ) { GText("${rank + 1}", 22f, C.Ink, FontWeight.Bold, Modifier.padding(top = 6.dp)) }
                }
            }
        }
    }
}

@Composable
private fun RankRow(rank: Int, e: Entry, max: Int, b: Board, index: Int) {
    val tint = when (rank) { 1 -> GOLD; 2 -> SILVER; 3 -> BRONZE; else -> C.Dim }
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { delay(index * 60L); shown = true }
    val a by animateFloatAsState(if (shown) 1f else 0f, tween(420, easing = FastOutSlowInEasing), label = "row")
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).graphicsLayer { alpha = a; translationX = (1f - a) * 40f }
        .then(if (e.me) Modifier.clip(RoundedCornerShape(4.dp)).background(C.Cyan.copy(alpha = 0.07f)).padding(8.dp) else Modifier)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            GText("#$rank", 13f, tint, FontWeight.Bold, Modifier.width(34.dp), mono = true)
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    GText(e.name, 14f, C.Main, FontWeight.SemiBold, maxLines = 1, modifier = Modifier.weight(1f, fill = false))
                    if (e.me) Box(Modifier.padding(start = 8.dp)) { Badge("you", C.Cyan) }
                }
            }
            GText(fmtHm(e.minutes), 13f, if (rank == 1 && e.minutes > 0) GOLD else C.Main, FontWeight.Bold, mono = true)
        }
        Bar(e.minutes.toDouble() / max, if (rank == 1) GOLD else C.Cyan, Modifier.padding(top = 7.dp, start = 34.dp), 5.dp, delayMs = index * 80)
        // seven day sparkline, today highlighted
        val dayMax = (e.days.maxOrNull() ?: 0).coerceAtLeast(1)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp, start = 34.dp).height(22.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
            e.days.forEachIndexed { d, m ->
                val isToday = b.weekStart.plusDays(d.toLong()) == b.today
                Box(
                    Modifier.weight(1f).height((3 + 19f * m / dayMax).dp).clip(RoundedCornerShape(2.dp))
                        .background(if (m == 0) Color.White.copy(alpha = 0.07f) else if (isToday) C.Lime else C.Cyan.copy(alpha = 0.6f))
                )
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 34.dp, top = 2.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            "MTWTFSS".forEach { ch -> GText(ch.toString(), 8.5f, C.Dim, align = TextAlign.Center, modifier = Modifier.weight(1f), mono = true) }
        }
    }
}

// ───────────────────────── Small input sheet ─────────────────────────
@Composable
private fun NameSheet(title: String, label: String, action: String, code: Boolean, onClose: () -> Unit, initial: String = "", submit: suspend (String) -> String?) {
    var text by remember { mutableStateOf(initial) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    GlassSheet(onClose) {
        GText(title, 20f, C.Main, FontWeight.SemiBold, Modifier.padding(bottom = 14.dp))
        OutlinedTextField(
            value = text, onValueChange = { text = if (code) it.uppercase().take(6) else it.take(40) }, label = { Text(label) }, singleLine = true,
            modifier = Modifier.fillMaxWidth(), colors = fieldColors(), shape = RoundedCornerShape(4.dp),
            keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(capitalization = if (code) KeyboardCapitalization.Characters else KeyboardCapitalization.Words)
        )
        err?.let { GText(it, 12.5f, C.Rose, modifier = Modifier.padding(top = 8.dp)) }
        PrimaryButton(if (busy) "…" else action, {
            if (busy) return@PrimaryButton
            busy = true; err = null
            scope.launch { val r = submit(text.trim()); busy = false; if (r == null) onClose() else err = r }
        }, Modifier.fillMaxWidth().padding(top = 16.dp))
    }
}
