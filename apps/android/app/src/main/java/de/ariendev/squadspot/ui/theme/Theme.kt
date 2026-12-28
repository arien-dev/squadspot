package de.ariendev.squadspot.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Values mirror shared/design-tokens/tokens.json. Live accent is reserved for
 * active live status marks, pulses and pins.
 */
data class SquadColors(
    val background: Color,
    val surface: Color,
    val surfaceGlass: Color,
    val border: Color,
    val borderStrong: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textTertiary: Color,
    val liveAccent: Color,
    val error: Color,
    val glassOpacity: Float,
    val isDark: Boolean,
)

private val LightSquadColors = SquadColors(
    background = Color(0xFFF7F7F5),
    surface = Color(0xFFFFFFFF),
    surfaceGlass = Color(0xFFFFFFFF).copy(alpha = 0.72f),
    border = Color(0xFF111111).copy(alpha = 0.10f),
    borderStrong = Color(0xFF111111).copy(alpha = 0.22f),
    textPrimary = Color(0xFF0A0A0A),
    textSecondary = Color(0xFF666666),
    textTertiary = Color(0xFF9B9B9B),
    liveAccent = Color(0xFF00C853),
    error = Color(0xFFB3261E),
    glassOpacity = 0.72f,
    isDark = false,
)

private val DarkSquadColors = SquadColors(
    background = Color(0xFF0A0A0A),
    surface = Color(0xFF141414),
    surfaceGlass = Color(0xFF141414).copy(alpha = 0.65f),
    border = Color(0xFFFFFFFF).copy(alpha = 0.12f),
    borderStrong = Color(0xFFFFFFFF).copy(alpha = 0.24f),
    textPrimary = Color(0xFFF5F5F5),
    textSecondary = Color(0xFF999999),
    textTertiary = Color(0xFF5F5F5F),
    liveAccent = Color(0xFF00E676),
    error = Color(0xFFFFB4AB),
    glassOpacity = 0.65f,
    isDark = true,
)

val LocalSquadColors = staticCompositionLocalOf { LightSquadColors }

object SquadDimens {
    val Grid = 8.dp
    val CardRadius = 20.dp
    val SheetRadius = 28.dp
    val PillRadius = 999.dp
    val ScreenPadding = 20.dp
}

private val SquadTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 34.sp,
        lineHeight = 38.sp,
        letterSpacing = (-0.8).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.4).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.2).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
        letterSpacing = (-0.2).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 18.sp,
        letterSpacing = 0.2.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 13.sp,
        lineHeight = 18.sp,
        letterSpacing = 0.2.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 15.sp,
        letterSpacing = 1.2.sp,
    ),
)

@Composable
fun SquadSpotTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colors = if (darkTheme) DarkSquadColors else LightSquadColors
    val materialColors = if (darkTheme) {
        darkColorScheme(
            primary = colors.textPrimary,
            onPrimary = colors.background,
            secondary = colors.textPrimary,
            onSecondary = colors.background,
            background = colors.background,
            onBackground = colors.textPrimary,
            surface = colors.surface,
            onSurface = colors.textPrimary,
            surfaceVariant = Color(0xFF1E1E1E),
            onSurfaceVariant = colors.textSecondary,
            outline = colors.borderStrong,
            error = colors.error,
            onError = Color(0xFF3B0907),
        )
    } else {
        lightColorScheme(
            primary = colors.textPrimary,
            onPrimary = colors.background,
            secondary = colors.textPrimary,
            onSecondary = colors.background,
            background = colors.background,
            onBackground = colors.textPrimary,
            surface = colors.surface,
            onSurface = colors.textPrimary,
            surfaceVariant = Color(0xFFECECE8),
            onSurfaceVariant = colors.textSecondary,
            outline = colors.borderStrong,
            error = colors.error,
            onError = Color.White,
        )
    }

    androidx.compose.runtime.CompositionLocalProvider(LocalSquadColors provides colors) {
        MaterialTheme(
            colorScheme = materialColors,
            typography = SquadTypography,
            content = content,
        )
    }
}
