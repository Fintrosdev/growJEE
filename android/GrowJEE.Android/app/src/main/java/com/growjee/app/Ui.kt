package com.growjee.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.matchParentSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.roundToInt
import kotlin.random.Random

object C {
    val Ink = Color(0xFF04060B)
    val Cyan = Color(0xFF4DF2E4)
    val Blue = Color(0xFFA7AFFF)
    val Main = Color(0xFFE9EEFB)
    val Muted = Color(0xFF8A94AB)
    val Dim = Color(0xFF6F7B94)
    val Gold = Color(0xFFFFD27D)
    val Green = Color(0xFFB6FF5C)
    val Lime = Color(0xFFB6FF5C)
    val Amber = Color(0xFFFFB547)
    val Rose = Color(0xFFFF5C8A)
    val Phys = Color(0xFF6CC8FF)
    val Chem = Color(0xFFFF9EC4)
    val MathC = Color(0xFFB8A4FF)
    val Sheet = Color(0xF20B111C)

    fun subject(s: String) = when (s) { "Physics" -> Phys; "Chemistry" -> Chem; "Mathematics" -> MathC; else -> Blue }
    fun pct(p: Double) = if (p >= 75) Green else if (p >= 45) Amber else Rose
}

@Composable
fun GrowTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(primary = C.Cyan, onPrimary = C.Ink, background = C.Ink, surface = C.Ink, onSurface = C.Main, onBackground = C.Main),
        content = content
    )
}

@Composable
fun GText(
    text: String, size: Float = 14f, color: Color = C.Main, weight: FontWeight = FontWeight.Normal,
    modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE, align: TextAlign? = null,
    mono: Boolean = false, display: Boolean = size >= 20f && weight >= FontWeight.SemiBold
) = Text(
    text, modifier, color = color, fontSize = size.sp, fontWeight = weight, maxLines = maxLines, overflow = TextOverflow.Ellipsis, textAlign = align,
    fontFamily = if (mono) Fonts.Mono else if (display) Fonts.Display else Fonts.Body,
    letterSpacing = if (display) (-0.4).sp else if (mono) 0.6.sp else 0.sp
)

/** Cut-corner (top-left and bottom-right) shape used by the web app's buttons. */
class CutShape(private val cut: Dp) : androidx.compose.ui.graphics.Shape {
    override fun createOutline(size: androidx.compose.ui.geometry.Size, layoutDirection: androidx.compose.ui.unit.LayoutDirection, density: androidx.compose.ui.unit.Density): androidx.compose.ui.graphics.Outline {
        val c = with(density) { cut.toPx() }
        val p = androidx.compose.ui.graphics.Path().apply {
            moveTo(c, 0f); lineTo(size.width, 0f); lineTo(size.width, size.height - c); lineTo(size.width - c, size.height); lineTo(0f, size.height); lineTo(0f, c); close()
        }
        return androidx.compose.ui.graphics.Outline.Generic(p)
    }
}

// ───────────────────────── Background & surfaces ─────────────────────────
/** Global effect knobs. warp > 1 speeds the starfield up (the focus timer sets it). */
object Fx { @Volatile var boost = 0f }

private class Star(var x: Float, var y: Float, var z: Float, val c: Float)

@Composable
fun GlassBackground(content: @Composable BoxScope.() -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val cfg = remember { Cfg.get(ctx) }
    val running = cfg.timer.let { it != null && !it.isBreak && it.endMs > System.currentTimeMillis() }
    val target = if (running) 3.4f else 1f
    val stars = remember { List(170) { Star((Random.nextFloat() - .5f) * 2.4f, (Random.nextFloat() - .5f) * 2.4f, Random.nextFloat().coerceAtLeast(.05f), Random.nextFloat()) } }
    var frame by remember { androidx.compose.runtime.mutableLongStateOf(0L) }
    var warp by remember { mutableStateOf(1f) }
    var floor by remember { mutableStateOf(0f) }
    LaunchedEffect(target) {
        var last = 0L
        while (true) {
            androidx.compose.runtime.withFrameNanos { n ->
                val dt = if (last == 0L) 0f else ((n - last) / 1e9f).coerceAtMost(0.05f)
                last = n
                Fx.boost *= Math.pow(0.18, dt.toDouble()).toFloat()
                warp += ((target + Fx.boost) - warp) * (dt * 4f).coerceAtMost(1f)
                val dz = 0.028f * warp * dt
                for (st in stars) { st.z -= dz; if (st.z <= 0.03f) { st.x = (Random.nextFloat() - .5f) * 2.4f; st.y = (Random.nextFloat() - .5f) * 2.4f; st.z = 1f } }
                floor = (floor + dt * (0.35f + warp * 0.35f)) % 1f
                frame = n
            }
        }
    }
    Box(
        Modifier.fillMaxSize()
            .background(Color(0xFF04060B))
            .drawBehind {
                val tick = frame // read state so we redraw every frame
                val w = size.width; val h = size.height; val cx = w / 2; val cy = h * 0.46f; val f = maxOf(w, h) * 0.5f
                // soft glow
                drawCircle(Brush.radialGradient(listOf(Color(0xFF4DF2E4).copy(alpha = 0.10f), Color.Transparent), Offset(w * 0.5f, h * 0.18f), w * 0.9f), w * 0.9f, Offset(w * 0.5f, h * 0.18f))
                // perspective grid floor
                val hy = h * 0.74f
                for (i in 0 until 9) {
                    val p = ((i + floor) / 9f)
                    val y = hy + (h - hy) * p * p
                    drawLine(Color(0xFF4DF2E4).copy(alpha = 0.22f * p), Offset(0f, y), Offset(w, y), 1.2f)
                }
                for (k in -9..9) drawLine(Color(0xFF4DF2E4).copy(alpha = 0.12f), Offset(cx + k * w * 0.03f, hy), Offset(cx + k * w * 0.20f, h), 1.2f)
                // starfield with streaks
                val dzs = 0.028f * warp * 0.016f
                for (st in stars) {
                    val z2 = minOf(1.3f, st.z + dzs * (1 + warp * 1.6f))
                    val x1 = cx + st.x / st.z * f * .5f; val y1 = cy + st.y / st.z * f * .5f
                    val x2 = cx + st.x / z2 * f * .5f; val y2 = cy + st.y / z2 * f * .5f
                    if (x1 < -40 || x1 > w + 40 || y1 < -40 || y1 > h + 40) continue
                    val a = Math.pow((1 - st.z).toDouble(), 1.3).toFloat() * .95f
                    val col = if (st.c < .72f) Color(0xFFCFE0FF) else if (st.c < .93f) Color(0xFF4DF2E4) else Color(0xFFFFCF70)
                    drawLine(col.copy(alpha = a), Offset(x2, y2), Offset(x1 + .01f, y1 + .01f), (0.6f + (1 - st.z) * 2.2f), androidx.compose.ui.graphics.StrokeCap.Round)
                }
                if (tick < 0) drawRect(Color.Transparent)
            },
        content = content
    )
}

@Composable
fun GlassCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, padding: Dp = 18.dp, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(6.dp)
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed && onClick != null) 0.975f else 1f, androidx.compose.animation.core.spring(0.55f, 600f), label = "cardpress")
    var m = modifier
        .graphicsLayer { scaleX = sc; scaleY = sc }
        .clip(shape)
        .background(Brush.linearGradient(listOf(Color(0xEC0D1522), Color(0xF2070A12))))
        .border(1.dp, Color.White.copy(alpha = 0.08f), shape)
        .drawWithContent {
            drawContent()
            val l = 16.dp.toPx(); val t = 2.dp.toPx(); val c = Color(0xFF4DF2E4)
            drawRect(c, Offset(0f, 0f), androidx.compose.ui.geometry.Size(l, t)); drawRect(c, Offset(0f, 0f), androidx.compose.ui.geometry.Size(t, l))
            drawRect(c, Offset(size.width - l, size.height - t), androidx.compose.ui.geometry.Size(l, t)); drawRect(c, Offset(size.width - t, size.height - l), androidx.compose.ui.geometry.Size(t, l))
        }
    if (onClick != null) m = m.clickable(interactionSource = src, indication = null, onClick = onClick)
    Column(m.padding(padding), content = content)
}

/** Fade + rise into place once, staggered by index. */
fun Modifier.reveal(index: Int = 0): Modifier = composed {
    var shown by rememberSaveable { mutableStateOf(false) }
    val p = remember { Animatable(if (shown) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!shown) { delay(minOf(index, 10) * 55L); p.animateTo(1f, androidx.compose.animation.core.spring(0.75f, 140f)); shown = true }
    }
    graphicsLayer { alpha = p.value; translationY = (1f - p.value) * 56f; rotationX = (1f - p.value) * 14f; cameraDistance = 14f * density; scaleX = 0.94f + 0.06f * p.value; scaleY = 0.94f + 0.06f * p.value }
}

// ───────────────────────── Buttons & controls ─────────────────────────
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.95f else 1f, androidx.compose.animation.core.spring(0.5f, 700f), label = "press")
    Box(
        modifier.graphicsLayer { scaleX = sc; scaleY = sc; alpha = if (enabled) 1f else 0.45f }
            .clip(CutShape(9.dp))
            .background(if (pressed) Color(0xFF8FFFF3) else C.Cyan)
            .clickable(interactionSource = src, indication = null, enabled = enabled, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center
    ) { GText(text.uppercase(), 11.5f, C.Ink, FontWeight.Bold, mono = true) }
}

@Composable
fun GhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, color: Color = C.Main) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.95f else 1f, androidx.compose.animation.core.spring(0.5f, 700f), label = "press")
    Box(
        modifier.graphicsLayer { scaleX = sc; scaleY = sc }
            .clip(CutShape(9.dp))
            .background(if (pressed) C.Cyan.copy(alpha = 0.16f) else Color.White.copy(alpha = 0.04f))
            .border(BorderStroke(1.dp, if (pressed) C.Cyan.copy(alpha = 0.7f) else Color.White.copy(alpha = 0.15f)), CutShape(9.dp))
            .clickable(interactionSource = src, indication = null, onClick = onClick)
            .padding(horizontal = 18.dp, vertical = 11.dp),
        contentAlignment = Alignment.Center
    ) { GText(text.uppercase(), 11f, color, FontWeight.Medium, mono = true) }
}

@Composable
fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    val bg by androidx.compose.animation.animateColorAsState(if (selected) C.Cyan else Color.Transparent, tween(200), label = "chip")
    Box(
        Modifier.clip(RoundedCornerShape(3.dp)).background(bg).border(1.dp, if (selected) C.Cyan else Color.White.copy(alpha = 0.14f), RoundedCornerShape(3.dp))
            .clickable(onClick = onClick).padding(horizontal = 13.dp, vertical = 8.dp)
    ) { GText(text, 11.5f, if (selected) C.Ink else C.Muted, FontWeight.Bold, mono = true) }
}

@Composable
fun Badge(text: String, color: Color) {
    if (text.isBlank()) return
    Box(Modifier.clip(RoundedCornerShape(3.dp)).border(1.dp, color.copy(alpha = 0.6f), RoundedCornerShape(3.dp)).background(color.copy(alpha = 0.08f)).padding(horizontal = 8.dp, vertical = 3.dp)) {
        GText(text.uppercase(), 9.5f, color, FontWeight.Bold, mono = true)
    }
}

@Composable
fun SwitchRow(title: String, detail: String = "", checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            GText(title, 14.5f, C.Main, FontWeight.SemiBold)
            if (detail.isNotBlank()) GText(detail, 12f, C.Muted)
        }
        Switch(
            checked = checked, onCheckedChange = onChange, enabled = enabled,
            colors = SwitchDefaults.colors(
                checkedThumbColor = C.Ink, checkedTrackColor = C.Cyan, uncheckedThumbColor = C.Muted,
                uncheckedTrackColor = Color.White.copy(alpha = 0.12f), uncheckedBorderColor = Color.Transparent
            )
        )
    }
}

@Composable
fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = C.Cyan, unfocusedBorderColor = Color.White.copy(alpha = 0.2f),
    focusedTextColor = C.Main, unfocusedTextColor = C.Main, cursorColor = C.Cyan,
    focusedLabelColor = C.Cyan, unfocusedLabelColor = C.Muted,
    focusedContainerColor = Color.Black.copy(alpha = 0.25f), unfocusedContainerColor = Color.Black.copy(alpha = 0.2f)
)

@Composable
fun ChoiceField(label: String, value: String, options: List<String>, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    Box(modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = value, onValueChange = {}, readOnly = true, label = { Text(label) },
            trailingIcon = { Text("▾", color = C.Muted) }, modifier = Modifier.fillMaxWidth(), colors = fieldColors(), shape = RoundedCornerShape(4.dp)
        )
        Box(Modifier.matchParentSize().clickable { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, containerColor = Color(0xF2161C2B)) {
            options.forEach { o -> DropdownMenuItem(text = { Text(o, color = C.Main) }, onClick = { onPick(o); open = false }) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GlassSheet(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = C.Sheet, contentColor = C.Main, scrimColor = Color.Black.copy(alpha = 0.55f)) {
        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp).padding(bottom = 28.dp), content = content)
    }
}

// ───────────────────────── Progress ─────────────────────────
@Composable
fun Bar(ratio: Double, color: Color, modifier: Modifier = Modifier, height: Dp = 8.dp, delayMs: Int = 0) {
    var go by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { go = true }
    val f by animateFloatAsState(if (go) ratio.coerceIn(0.0, 1.0).toFloat() else 0f, androidx.compose.animation.core.spring(0.8f, 60f, 0.001f), label = "bar")
    val t = rememberInfiniteTransition(label = "shine")
    val sh by t.animateFloat(-0.3f, 1.3f, infiniteRepeatable(tween(2600, 800 + delayMs, LinearEasing)), label = "sh")
    Box(modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(2.dp)).background(Color.White.copy(alpha = 0.08f))) {
        Box(
            Modifier.fillMaxWidth(f).height(height).clip(RoundedCornerShape(2.dp))
                .background(Brush.horizontalGradient(listOf(color, androidx.compose.ui.graphics.lerp(color, C.Lime, 0.55f))))
                .drawWithContent {
                    drawContent()
                    val x = size.width * sh
                    drawRect(Brush.horizontalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.35f), Color.Transparent), startX = x - 40f, endX = x + 40f))
                }
        )
    }
}

@Composable
fun ProgressRow(label: String, right: String, ratio: Double, color: Color, delay: Int = 0) {
    Column(Modifier.padding(top = 12.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            GText(label, 13f, C.Main, FontWeight.SemiBold)
            GText(right, 12f, C.Muted)
        }
        Bar(ratio, color, Modifier.padding(top = 6.dp), delayMs = delay)
    }
}

@Composable
fun ListRow(title: String, detail: String, right: String = "", tint: Color = C.Blue, rightColor: Color = C.Cyan) {
    Row(Modifier.fillMaxWidth().padding(top = 11.dp), verticalAlignment = Alignment.Top) {
        Box(Modifier.padding(top = 6.dp, end = 11.dp).size(8.dp).clip(CircleShape).background(tint))
        Column(Modifier.weight(1f)) {
            GText(title, 13.5f, C.Main, FontWeight.SemiBold, maxLines = 1)
            GText(detail, 11.5f, C.Muted)
        }
        if (right.isNotBlank()) GText(right, 12.5f, rightColor, FontWeight.SemiBold, Modifier.padding(start = 10.dp))
    }
}

// ───────────────────────── Glitch effects ─────────────────────────
/** Text that occasionally RGB-splits and jitters. Also glitches once when it first appears or when [key] changes. */
@Composable
fun GlitchText(
    text: String, size: Float, color: Color = C.Main, weight: FontWeight = FontWeight.Bold,
    modifier: Modifier = Modifier, intensity: Float = 1f, key: Any = text, calm: Boolean = false
) {
    var burst by remember { mutableStateOf(0f) }
    LaunchedEffect(key) {
        repeat(5) { burst = Random.nextFloat(); delay(45) }
        burst = 0f
        while (!calm) {
            delay(Random.nextLong(3500, 8000))
            repeat(Random.nextInt(3, 7)) { burst = Random.nextFloat(); delay(40) }
            burst = 0f
        }
    }
    val off = burst * 9f * intensity
    val dy = (Random.nextFloat() - 0.5f) * 5f * burst * intensity
    Box(modifier) {
        if (burst > 0f) {
            GText(text, size, C.Rose.copy(alpha = 0.85f), weight, Modifier.offset { IntOffset((-off).roundToInt(), dy.roundToInt()) })
            GText(text, size, C.Cyan.copy(alpha = 0.85f), weight, Modifier.offset { IntOffset(off.roundToInt(), (-dy).roundToInt()) })
        }
        GText(text, size, color, weight, Modifier.offset { IntOffset((off * 0.3f).roundToInt(), 0) })
    }
}

private const val NOISE = "▓▒░█#@%&§¤<>/\\|"

/** Locked: endlessly scrambling. Unlocked: decodes from noise to the real text once. */
@Composable
fun DecodeText(target: String, locked: Boolean, size: Float, color: Color, modifier: Modifier = Modifier) {
    var shown by remember(target, locked) { mutableStateOf(scramble(target, 0f)) }
    LaunchedEffect(target, locked) {
        if (locked) {
            while (true) { shown = scramble(target, 0f); delay(90) }
        } else {
            val steps = 22
            for (i in 0..steps) { shown = scramble(target, i / steps.toFloat()); delay(40) }
            shown = target
        }
    }
    GText(shown, size, color, FontWeight.SemiBold, modifier)
}

private fun scramble(t: String, reveal: Float): String {
    val n = (t.length * reveal).toInt()
    return buildString { t.forEachIndexed { i, ch -> append(if (ch == ' ' || i < n) ch else NOISE[Random.nextInt(NOISE.length)]) } }
}

/** CRT scanlines plus a slow bright band sweeping down. */
fun Modifier.scanlines(): Modifier = composed {
    val t = rememberInfiniteTransition(label = "scan")
    val y by t.animateFloat(0f, 1f, infiniteRepeatable(tween(3800, easing = LinearEasing)), label = "y")
    drawWithContent {
        drawContent()
        var yy = 0f
        while (yy < size.height) { drawLine(Color.Black.copy(alpha = 0.16f), Offset(0f, yy), Offset(size.width, yy), 1f); yy += 4f }
        val by = size.height * y
        drawRect(Brush.verticalGradient(listOf(Color.Transparent, C.Cyan.copy(alpha = 0.10f), Color.Transparent), startY = by - 40f, endY = by + 40f))
    }
}
