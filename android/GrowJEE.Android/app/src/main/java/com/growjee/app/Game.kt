package com.growjee.app

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

// ───────────── Game maths: identical to the web app's m3d.js ─────────────
val RANKS = listOf("Recruit", "Cadet", "Navigator", "Pilot", "Commander", "Vanguard", "Warden", "Legend", "Mythic")
val HUES = listOf(205f, 185f, 165f, 130f, 55f, 28f, 330f, 275f, 0f)

class Game(val xp: Int, val lvl: Int, val lo: Int, val hi: Int, val pct: Float, val rank: String, val hue: Float, val starSum: Int, val streak: Int, val chapters: Int)

class Mission(val label: String, val cur: Double, val goal: Double, val unit: String)

object Pending { var focus: NextMove? = null }

class NextMove(val tag: String, val text: String, val subject: String = "", val chapter: String = "", val type: String = "")

private fun ratedStars(c: org.json.JSONObject): Int = if (c.str("mockMarks").isBlank()) 0 else stars(c.num("mockMarks"))

fun computeGame(vm: AppVm): Game {
    val daily = vm.records("daily").objs(); val qs = vm.records("questions").objs(); val m = vm.master().objs()
    val mins = daily.sumOf { it.num("Duration (min)") }
    val att = qs.sumOf { it.num("Attempted") }; val cor = qs.sumOf { it.num("Correct") }
    val starSum = m.sumOf { ratedStars(it) }
    val done = m.count { it.str("status") == "Completed" }
    val revs = vm.records("revisions").objs().count { it.str("Status") == "Completed" }
    val res = vm.records("mistakes").objs().count { it.str("Resolved?") == "Yes" }
    val xp = Math.round(mins + cor * 2 + att * .5 + starSum * 30 + done * 80 + vm.records("mocks").length() * 100 + revs * 40 + res * 15).toInt()
    val lvl = Math.floor(sqrt(xp / 100.0)).toInt() + 1
    val lo = 100 * (lvl - 1) * (lvl - 1); val hi = 100 * lvl * lvl
    val ri = min(RANKS.size - 1, (lvl - 1) / 2)
    val days = daily.mapNotNull { parseDate(it.str("Date")) }.toSet()
    var d = LocalDate.now(); var streak = 0
    if (!days.contains(d)) d = d.minusDays(1)
    while (days.contains(d)) { streak++; d = d.minusDays(1) }
    return Game(xp, lvl, lo, hi, ((xp - lo).toFloat() / (hi - lo)).coerceIn(0f, 1f), RANKS[ri], HUES[ri], starSum, streak, m.size)
}

fun computeMissions(vm: AppVm): List<Mission> {
    val t = LocalDate.now()
    val mins = vm.records("daily").objs().filter { parseDate(it.str("Date")) == t }.sumOf { it.num("Duration (min)") }
    val att = vm.records("questions").objs().filter { parseDate(it.str("Date")) == t }.sumOf { it.num("Attempted") }
    val revs = vm.records("revisions").objs().count { it.str("Status") == "Completed" && parseDate(it.str("Completed date")) == t }
    val rated = vm.records("chapterMarks").objs().count { parseDate(it.str("date")) == t }
    return listOf(Mission("Study 90 minutes", mins, 90.0, "min"), Mission("Attempt 30 questions", att, 30.0, "qs"),
        Mission("Complete a revision", revs.toDouble(), 1.0, ""), Mission("Rate a chapter", rated.toDouble(), 1.0, ""))
}

fun computeNextMove(vm: AppVm): NextMove {
    val today = LocalDate.now()
    val due = vm.records("revisions").objs().filter { it.str("Status") != "Completed" && (parseDate(it.str("Due date"))?.let { d -> !d.isAfter(today) } ?: false) }.minByOrNull { it.str("Due date") }
    if (due != null) return NextMove("REVISION DUE", "${due.str("Chapter", "Revision")} · due ${due.str("Due date")}", due.str("Subject"), due.str("Chapter"), "Revision")
    val m = vm.master().objs()
    val weak = m.filter { it.str("mockMarks").isNotBlank() }.minByOrNull { it.num("mockMarks") }
    val weakScore = weak?.num("mockMarks") ?: 100.0
    if (weak != null && weakScore < 80.0) return NextMove("WEAKEST STAR", "${weak.str("chapter")} · ${weak.str("mockMarks")}/100", weak.str("subject"), weak.str("chapter"), "Problem Practice")
    if (m.none { it.str("mockMarks").isNotBlank() }) return NextMove("FIRST STEP", "Rate a chapter to light your first star")
    return NextMove("KEEP MOVING", "Start a focus run and bank some XP")
}

// ───────────── 3D crystal (octahedron projected by hand, drag to spin, double-tap to burst) ─────────────
private class V3(val x: Float, val y: Float, val z: Float)

@Composable
fun Crystal(hue: Float, level: Int, modifier: Modifier = Modifier) {
    var ry by remember { mutableFloatStateOf(25f) }
    var rx by remember { mutableFloatStateOf(-18f) }
    var vy by remember { mutableFloatStateOf(0.35f) }
    var drag by remember { mutableStateOf(false) }
    var spin by remember { mutableFloatStateOf(0f) }
    val pulse by rememberInfiniteTransition(label = "core").animateFloat(0.85f, 1.25f, infiniteRepeatable(tween(1300, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "p")
    val float by rememberInfiniteTransition(label = "fl").animateFloat(-6f, 6f, infiniteRepeatable(tween(3200, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "f")
    LaunchedEffect(Unit) {
        var last = 0L
        while (true) withFrameNanos { n ->
            val dt = if (last == 0L) 0f else ((n - last) / 1e9f).coerceAtMost(0.05f); last = n
            if (!drag) { ry += vy * dt * 60f; vy += (0.35f - vy) * (dt * 1.8f) }
            spin += dt * 40f
        }
    }
    Box(modifier.height(240.dp).fillMaxWidth().pointerInput(Unit) {
        detectDragGestures(onDragStart = { drag = true }, onDragEnd = { drag = false }, onDragCancel = { drag = false }) { ch, d ->
            ch.consume(); ry += d.x * 0.55f; rx = (rx - d.y * 0.4f).coerceIn(-70f, 70f)
        }
    }.pointerInput(Unit) { detectTapGestures(onDoubleTap = { vy = 14f; Fx.boost = 4f }) }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxWidth().height(240.dp)) {
            val cx = size.width / 2; val cy = size.height / 2 - 6.dp.toPx() + float.dp.toPx() * 0.5f
            val R = 58.dp.toPx(); val H = 84.dp.toPx(); val cam = 520.dp.toPx()
            fun rot(v: V3, ay: Float, ax: Float): V3 {
                val a = Math.toRadians(ay.toDouble()); val b = Math.toRadians(ax.toDouble())
                val x1 = (v.x * cos(a) + v.z * sin(a)).toFloat(); val z1 = (-v.x * sin(a) + v.z * cos(a)).toFloat()
                val y2 = (v.y * cos(b) - z1 * sin(b)).toFloat(); val z2 = (v.y * sin(b) + z1 * cos(b)).toFloat()
                return V3(x1, y2, z2)
            }
            fun proj(v: V3): Offset { val s = cam / (cam - v.z); return Offset(cx + v.x * s, cy + v.y * s) }
            // ground shadow
            drawOval(Color(0xFF4DF2E4).copy(alpha = 0.16f), Offset(cx - 62.dp.toPx(), size.height - 30.dp.toPx()), androidx.compose.ui.geometry.Size(124.dp.toPx(), 14.dp.toPx()))
            // core glow behind
            val glow = Color.hsv(hue, 0.65f, 1f)
            drawCircle(Brush.radialGradient(listOf(glow.copy(alpha = 0.55f), Color.Transparent), Offset(cx, cy), 120.dp.toPx() * pulse), 120.dp.toPx() * pulse, Offset(cx, cy))
            // rings (behind half then front half drawn after the crystal would be nicer; keep it light: one full ring each)
            fun ring(radius: Float, tilt: Float, speed: Float, col: Color, dashed: Boolean) {
                val path = Path(); val n = 72
                for (i in 0..n) {
                    val t = Math.toRadians((i * 360.0 / n) + spin * speed)
                    val p = proj(rot(rot(V3((cos(t) * radius).toFloat(), 0f, (sin(t) * radius).toFloat()), 0f, tilt), ry * 0.15f, rx))
                    if (i == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y)
                }
                drawPath(path, col, style = Stroke(1.2.dp.toPx(), cap = StrokeCap.Round, pathEffect = if (dashed) androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(8f, 10f)) else null))
            }
            ring(100.dp.toPx(), 74f, 1f, glow.copy(alpha = 0.55f), false)
            ring(126.dp.toPx(), 74f + 30f, -0.6f, Color.White.copy(alpha = 0.22f), true)
            // octahedron faces
            val top = V3(0f, -H, 0f); val bot = V3(0f, H, 0f)
            val eq = listOf(V3(R, 0f, 0f), V3(0f, 0f, R), V3(-R, 0f, 0f), V3(0f, 0f, -R))
            class Face(val a: V3, val b: V3, val c: V3)
            val faces = ArrayList<Face>()
            for (i in 0 until 4) { faces += Face(top, eq[i], eq[(i + 1) % 4]); faces += Face(bot, eq[(i + 1) % 4], eq[i]) }
            val light = V3(-0.45f, -0.6f, 0.65f)
            val drawn = faces.map { f ->
                val a = rot(f.a, ry, rx); val b = rot(f.b, ry, rx); val c = rot(f.c, ry, rx)
                val ux = b.x - a.x; val uy = b.y - a.y; val uz = b.z - a.z; val vx = c.x - a.x; val vy2 = c.y - a.y; val vz = c.z - a.z
                var nx = uy * vz - uz * vy2; var ny = uz * vx - ux * vz; var nz = ux * vy2 - uy * vx
                val len = sqrt(nx * nx + ny * ny + nz * nz).coerceAtLeast(0.0001f); nx /= len; ny /= len; nz /= len
                val lum = (nx * light.x + ny * light.y + nz * light.z)
                Triple((a.z + b.z + c.z) / 3f, lum, listOf(proj(a), proj(b), proj(c)))
            }.sortedBy { it.first }
            for ((_, lum, pts) in drawn) {
                val v = (0.55f + 0.45f * lum.coerceIn(-1f, 1f)).coerceIn(0.28f, 1f)
                val path = Path().apply { moveTo(pts[0].x, pts[0].y); lineTo(pts[1].x, pts[1].y); lineTo(pts[2].x, pts[2].y); close() }
                drawPath(path, Brush.linearGradient(listOf(Color.hsv(hue, 0.55f, min(1f, v + 0.2f)).copy(alpha = 0.82f), Color.hsv((hue + 40f) % 360f, 0.85f, v * 0.55f).copy(alpha = 0.78f)), pts[0], pts[2]))
                drawPath(path, Color.White.copy(alpha = 0.45f), style = Stroke(1.1.dp.toPx()))
            }
            // hot core
            drawCircle(Brush.radialGradient(listOf(Color.White, glow.copy(alpha = 0.8f), Color.Transparent), Offset(cx, cy), 26.dp.toPx() * pulse), 26.dp.toPx() * pulse, Offset(cx, cy))
        }
        GText("LV %02d".format(level), 11f, C.Cyan, FontWeight.Bold, Modifier.align(Alignment.BottomCenter), mono = true)
    }
}

// ───────────── Dashboard command deck ─────────────
@Composable
fun CommandDeck(vm: AppVm, onNav: (String) -> Unit, onStartFocus: (NextMove) -> Unit) {
    val g = remember(vm.tick) { computeGame(vm) }
    val missions = remember(vm.tick) { computeMissions(vm) }
    val next = remember(vm.tick) { computeNextMove(vm) }
    val xp by animateIntAsState(g.xp, tween(1400, easing = FastOutSlowInEasing), label = "xp")
    GlassCard(Modifier.fillMaxWidth(), padding = 18.dp) {
        Crystal(g.hue, g.lvl)
        GText("// RANK", 10f, C.Cyan, FontWeight.Medium, mono = true, modifier = Modifier.padding(top = 4.dp))
        GText(g.rank.uppercase(), 30f, Color.White, FontWeight.SemiBold, Modifier.padding(top = 4.dp, bottom = 12.dp))
        Bar(g.pct.toDouble(), C.Cyan, height = 10.dp)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            GText("%,d XP".format(xp), 11.5f, Color.White, FontWeight.Bold, mono = true)
            GText("%,d to LV %d".format(g.hi - g.xp, g.lvl + 1), 11.5f, C.Muted, mono = true)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Stat("🔥 ${g.streak}", "DAY STREAK")
            Stat("★ ${g.starSum}", "STARS", C.Amber)
            Stat("${g.chapters}", "CHAPTERS")
        }
        Row(
            Modifier.fillMaxWidth().padding(top = 16.dp).clip(RoundedCornerShape(4.dp)).background(C.Cyan.copy(alpha = 0.04f))
                .border(1.dp, C.Cyan.copy(alpha = 0.3f), RoundedCornerShape(4.dp)).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                GText(next.tag, 9f, C.Amber, FontWeight.Bold, mono = true)
                GText(next.text, 13.5f, Color(0xFFEAF0FF), FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))
            }
            if (next.chapter.isNotBlank() || next.tag == "KEEP MOVING") PrimaryButton("Focus", { onStartFocus(next) }, Modifier.padding(start = 10.dp))
        }
        GText("TODAY'S MISSIONS", 10.5f, C.Muted, FontWeight.Medium, mono = true, modifier = Modifier.padding(top = 18.dp, bottom = 4.dp))
        missions.forEach { MissionRow(it) }
        if (missions.all { it.cur >= it.goal }) GText("ALL MISSIONS CLEAR", 11f, C.Lime, FontWeight.Bold, Modifier.padding(top = 10.dp), mono = true)
    }
}

@Composable
private fun Stat(value: String, label: String, tint: Color = Color.White) {
    Column {
        GText(value, 20f, tint, FontWeight.SemiBold)
        GText(label, 9.5f, C.Muted, mono = true)
    }
}

@Composable
private fun MissionRow(m: Mission) {
    val done = m.cur >= m.goal
    val ck by animateFloatAsState(if (done) 1f else 0f, tween(500, easing = FastOutSlowInEasing), label = "ck")
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(22.dp).clip(CircleShape).background(C.Lime.copy(alpha = ck)).border(2.dp, if (done) C.Lime else Color.White.copy(alpha = 0.18f), CircleShape),
            contentAlignment = Alignment.Center
        ) { if (done) GText("✓", 12f, Color(0xFF06130A), FontWeight.Bold) }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
            GText(m.label, 13.5f, if (done) C.Lime else C.Main, FontWeight.SemiBold)
            Bar((m.cur / m.goal), if (done) C.Lime else C.Cyan, Modifier.padding(top = 5.dp), 4.dp)
        }
        GText("${min(m.cur, 9999.0).toInt()}/${m.goal.toInt()}${if (m.unit.isNotBlank()) " " + m.unit else ""}", 11f, C.Muted, mono = true)
    }
}
