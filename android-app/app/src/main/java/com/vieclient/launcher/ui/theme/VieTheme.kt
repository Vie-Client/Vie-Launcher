package com.vieclient.launcher.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * Shared design tokens matching platforms/shared/theme-tokens.json exactly.
 */
object VieColors {
    val BgBase = Color(0xFF0A0A0D)
    val BgChrome = Color(0xFF0F0F13)
    val BgSurface = Color(0xFF141419)
    val BgSurfaceHover = Color(0xFF1B1B22)
    val BgWell = Color(0xFF0B0B0F)
    val BorderSubtle = Color(0xFF1E1E26)
    val BorderDefault = Color(0xFF282832)
    val BorderStrong = Color(0xFF3A3A47)
    val InkPrimary = Color(0xFFF4F4F6)
    val InkSecondary = Color(0xFF9A9AA6)
    val InkMuted = Color(0xFF6A6A76)
    val Crimson = Color(0xFFD92626)
    val CrimsonHover = Color(0xFFEA3535)
    val Bronze = Color(0xFFD4A94E)
    val BronzeBright = Color(0xFFE8C574)
    val Jade = Color(0xFF10B981)
    val JadeSoft = Color(0x2410B981)
    val BronzeSoft = Color(0x24D4A94E)
    val CrimsonSoft = Color(0x24D92626)
}

private val VieDarkScheme = darkColorScheme(
    primary = VieColors.Crimson,
    onPrimary = Color.White,
    secondary = VieColors.Bronze,
    onSecondary = VieColors.BgBase,
    tertiary = VieColors.Jade,
    background = VieColors.BgBase,
    onBackground = VieColors.InkPrimary,
    surface = VieColors.BgSurface,
    onSurface = VieColors.InkPrimary,
    surfaceVariant = VieColors.BgSurfaceHover,
    onSurfaceVariant = VieColors.InkSecondary,
    outline = VieColors.BorderDefault,
    outlineVariant = VieColors.BorderSubtle,
)

private val VieTypography = Typography(
    headlineSmall = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Bold, color = VieColors.InkPrimary),
    titleMedium = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = VieColors.InkPrimary),
    bodyMedium = TextStyle(fontSize = 13.sp, color = VieColors.InkSecondary),
    bodySmall = TextStyle(fontSize = 11.5.sp, color = VieColors.InkMuted),
    labelMedium = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = VieColors.InkPrimary),
)

@Composable
fun VieLauncherTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = VieDarkScheme,
        typography = VieTypography,
        content = content,
    )
}
