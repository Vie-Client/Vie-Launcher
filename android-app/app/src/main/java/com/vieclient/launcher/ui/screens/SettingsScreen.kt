package com.vieclient.launcher.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.viewmodel.VieUiState

@Composable
fun SettingsScreen(
    state: VieUiState,
    onLanguageChange: (String) -> Unit,
    onSoundChange: (Boolean) -> Unit,
) {
    val isVi = state.language == "vi"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = if (isVi) "Cài đặt" else "Settings",
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = VieColors.InkPrimary,
        )

        Surface(
            shape = RoundedCornerShape(14.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.BorderSubtle),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(if (isVi) "Ngôn ngữ" else "Language", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = VieColors.InkPrimary)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("vi" to "Tiếng Việt", "en" to "English").forEach { (code, label) ->
                        FilterChip(
                            selected = state.language == code,
                            onClick = { onLanguageChange(code) },
                            label = { Text(label) },
                        )
                    }
                }
                HorizontalDivider(color = VieColors.BorderSubtle)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        Text(if (isVi) "Phản hồi âm thanh chạm" else "Tactile audio feedback", fontSize = 13.sp, color = VieColors.InkPrimary)
                        Text(if (isVi) "Hiệu ứng nhẹ khi chuyển tab & tối ưu." else "Subtle feedback on tap & tune.", fontSize = 11.sp, color = VieColors.InkMuted)
                    }
                    Switch(checked = state.soundFeedback, onCheckedChange = onSoundChange)
                }
            }
        }

        Surface(
            shape = RoundedCornerShape(14.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.BorderSubtle),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (isVi) "Nhân native JNI" else "Native JNI Engine", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = VieColors.InkPrimary)
                Text(
                    text = if (state.jniLoaded) {
                        "libvie_boost_jni.so · arm64-v8a · 16KB Page Aligned · Bionic"
                    } else {
                        "JVM Fallback mode"
                    },
                    fontSize = 11.5.sp,
                    color = if (state.jniLoaded) VieColors.Jade else VieColors.InkMuted,
                )
                Text(
                    text = "${state.hardware.osName} · ${state.hardware.logicalCores} cores · ${state.hardware.totalRamMb} MB RAM",
                    fontSize = 11.5.sp,
                    color = VieColors.InkSecondary,
                )
            }
        }
    }
}
