package com.vieclient.launcher.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vieclient.launcher.R
import com.vieclient.launcher.data.BoostPreset
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.viewmodel.VieUiState

@Composable
fun HomeScreen(
    state: VieUiState,
    onSelectPreset: (BoostPreset) -> Unit,
    onLaunchBoost: () -> Unit,
    onOpenVie: () -> Unit,
) {
    val isVi = state.language == "vi"
    val inst = state.activeInstance
    val availGb = if (state.telemetry.availRamMb > 0) {
        String.format("%.1f", state.telemetry.availRamMb / 1024.0)
    } else if (state.hardware.availRamMb > 0) {
        String.format("%.1f", state.hardware.availRamMb / 1024.0)
    } else "--"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Hero active profile card
        Surface(
            shape = RoundedCornerShape(16.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.BorderDefault),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box(
                modifier = Modifier
                    .background(
                        Brush.linearGradient(
                            listOf(
                                VieColors.Crimson.copy(alpha = 0.22f),
                                VieColors.BgSurface,
                                VieColors.Bronze.copy(alpha = 0.14f),
                            ),
                        ),
                    )
                    .padding(18.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Image(
                                painter = painterResource(id = R.drawable.vie_logo),
                                contentDescription = "Vie Client",
                                modifier = Modifier.size(34.dp),
                            )
                            Column {
                                Text(
                                    text = if (isVi) "Hồ sơ đang chọn" else "Active Profile",
                                    fontSize = 11.sp,
                                    color = VieColors.BronzeBright,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = inst.name,
                                    fontSize = 21.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = VieColors.InkPrimary,
                                )
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (state.jniLoaded) VieColors.JadeSoft else VieColors.BgWell,
                            border = BorderStroke(
                                1.dp,
                                if (state.jniLoaded) VieColors.Jade.copy(alpha = 0.45f) else VieColors.BorderSubtle,
                            ),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(6.dp)
                                        .clip(CircleShape)
                                        .background(if (state.jniLoaded) VieColors.Jade else VieColors.InkMuted),
                                )
                                Text(
                                    text = if (state.jniLoaded) "JNI 16KB" else "JVM",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (state.jniLoaded) VieColors.Jade else VieColors.InkMuted,
                                )
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        BadgeChip(inst.mcVersion)
                        BadgeChip(inst.loader, accent = true)
                        BadgeChip("${inst.ramMb / 1024} GB RAM")
                        BadgeChip(inst.renderer.label)
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = onLaunchBoost,
                            colors = ButtonDefaults.buttonColors(containerColor = VieColors.Crimson),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f).height(44.dp),
                        ) {
                            Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (isVi) "Chơi ngay" else "Play Now", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = onOpenVie,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, VieColors.Bronze.copy(alpha = 0.5f)),
                            modifier = Modifier.height(44.dp),
                        ) {
                            Icon(
                                Icons.Rounded.AutoAwesome,
                                contentDescription = null,
                                tint = VieColors.BronzeBright,
                                modifier = Modifier.size(16.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("Vie Client", color = VieColors.BronzeBright, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }

        // Live hardware telemetry strip
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.BorderSubtle),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.padding(14.dp).fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                MetricCol(
                    label = "CPU",
                    value = "${state.telemetry.cpuLoadPct.toInt()}%",
                    icon = Icons.Rounded.Memory,
                )
                MetricCol(
                    label = if (isVi) "RAM Trống" else "RAM Free",
                    value = "$availGb GB",
                    icon = Icons.Rounded.Storage,
                )
                MetricCol(
                    label = if (isVi) "Nhân CPU" else "Cores",
                    value = "${state.hardware.logicalCores}",
                    icon = Icons.Rounded.Speed,
                )
            }
        }

        // Quick boost preset selector (2x2 grid)
        Text(
            text = if (isVi) "Chế độ tăng tốc nhanh" else "Quick Boost Mode",
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = VieColors.InkPrimary,
        )
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            BoostPreset.entries.chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    pair.forEach { preset ->
                        val selected = inst.preset == preset
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (selected) VieColors.BronzeSoft else VieColors.BgSurface,
                            border = BorderStroke(
                                1.dp,
                                if (selected) VieColors.Bronze else VieColors.BorderSubtle,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onSelectPreset(preset) },
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = when (preset) {
                                        BoostPreset.TURBO -> Icons.Rounded.Bolt
                                        BoostPreset.COMPETITIVE -> Icons.Rounded.LocalFireDepartment
                                        BoostPreset.BALANCED -> Icons.Rounded.Tune
                                        BoostPreset.LOW_END -> Icons.Rounded.Eco
                                    },
                                    contentDescription = null,
                                    tint = if (selected) VieColors.BronzeBright else VieColors.InkMuted,
                                    modifier = Modifier.size(18.dp),
                                )
                                Column {
                                    Text(
                                        text = if (isVi) preset.labelVi else preset.labelEn,
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = VieColors.InkPrimary,
                                    )
                                    Text(
                                        text = "Score ${preset.score}",
                                        fontSize = 10.5.sp,
                                        color = VieColors.InkMuted,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun BadgeChip(label: String, accent: Boolean = false) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = if (accent) VieColors.BronzeSoft else VieColors.BgWell,
        border = BorderStroke(1.dp, if (accent) VieColors.Bronze.copy(alpha = 0.4f) else VieColors.BorderSubtle),
    ) {
        Text(
            text = label,
            fontSize = 10.5.sp,
            fontWeight = FontWeight.Medium,
            color = if (accent) VieColors.BronzeBright else VieColors.InkSecondary,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}

@Composable
private fun MetricCol(
    label: String,
    value: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(icon, contentDescription = null, tint = VieColors.Jade, modifier = Modifier.size(18.dp))
        Column {
            Text(label, fontSize = 10.sp, color = VieColors.InkMuted)
            Text(value, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = VieColors.InkPrimary)
        }
    }
}
