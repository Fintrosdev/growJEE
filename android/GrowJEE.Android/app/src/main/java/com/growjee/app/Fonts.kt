package com.growjee.app

import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight

/** Same three typefaces as the web app: Unbounded (display), DM Sans (body), JetBrains Mono (labels). Variable fonts, weight axis. */
@OptIn(ExperimentalTextApi::class)
private fun vf(res: Int, w: Int) = Font(res, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

object Fonts {
    val Display = FontFamily(vf(R.font.unbounded, 500), vf(R.font.unbounded, 600), vf(R.font.unbounded, 700))
    val Body = FontFamily(vf(R.font.dmsans, 400), vf(R.font.dmsans, 500), vf(R.font.dmsans, 600), vf(R.font.dmsans, 700))
    val Mono = FontFamily(vf(R.font.jbmono, 500), vf(R.font.jbmono, 700))
}
