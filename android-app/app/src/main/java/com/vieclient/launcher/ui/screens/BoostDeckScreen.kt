package com.vieclient.launcher.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vieclient.launcher.data.BoostPreset
import com.vieclient.launcher.data.MobileRenderer
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.viewmodel.VieUiState

@Composable
fun BoostDeckScreen(
    state: VieUiState,
    onSelectPreset: (BoostPreset) -> Unit,
    onSelectRenderer: (MobileRenderer) -> Unit,
    onApplyTune: () -> Unit,
    onRestore: () -> Unit,
) {
    val isVi = state.language == "vi"
    val inst = state.activeInstance
    val sweep by animateFloatAsState(targetValue = (inst.preset.score / 100f) * 360f, label = "boostScore")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            text = if (isVi) "Trung tâm tối ưu FPS" else "Boost Command Deck",
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = VieColors.InkPrimary,
        )

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.BorderDefault),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier.padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(contentAlignment = Alignment.Center, modifier = Modifier.size(96.dp)) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        drawArc(
                            color = VieColors.BorderSubtle,
                            startAngle = -90f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = 10.dp.toPx(), cap = StrokeCap.Round),
                        )
                        drawArc(
                            color = VieColors.Jade,
                            startAngle = -90f,
                            sweepAngle = sweep,
                            useCenter = false,
                            style = Stroke(width = 10.dp.toPx(), cap = StrokeCap.Round),
                        )
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "${inst.preset.score}",
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            color = VieColors.InkPrimary,
                        )
                        Text("SCORE", fontSize = 9.sp, color = VieColors.InkMuted)
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isVi) inst.preset.labelVi else inst.preset.labelEn,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = VieColors.BronzeBright,
                    )
                    Text(
                        text = if (isVi) {
                            "Tinh chỉnh 6 tệp config FPS + ưu tiên luồng C11 JNI."
                        } else {
                            "Tunes 6 FPS config files + C11 JNI thread priority."
                        },
                        fontSize = 12.sp,
                        color = VieColors.InkSecondary,
                    )
                }
            }
        }

        // Preset list
        BoostPreset.entries.forEach { preset ->
            val selected = inst.preset == preset
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (selected) VieColors.BronzeSoft else VieColors.BgSurface,
                border = BorderStroke(1.dp, if (selected) VieColors.Bronze else VieColors.BorderSubtle),
                modifier = Modifier.fillMaxWidth().clickable { onSelectPreset(preset) },
            ) {
                Row(
                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = if (isVi) preset.labelVi else preset.labelEn,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = VieColors.InkPrimary,
                    )
                    Text("${preset.score} / 100", fontSize = 12.sp, color = VieColors.Jade)
                }
            }
        }

        // Renderer selector (MobileGlues / Zink / ANGLE)
        Text(
            text = if (isVi) "Trình dựng đồ họa (Renderer)" else "Mobile Renderer",
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = VieColors.InkPrimary,
        )
        MobileRenderer.entries.forEach { r ->
            val active = inst.renderer == r
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (active) VieColors.JadeSoft else VieColors.BgSurface,
                border = BorderStroke(1.dp, if (active) VieColors.Jade else VieColors.BorderSubtle),
                modifier = Modifier.fillMaxWidth().clickable { onSelectRenderer(r) },
            ) {
                Row(
                    modifier = Modifier.padding(12.dp).fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column {
                        Text(r.label, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, color = VieColors.InkPrimary)
                        Text(r.subtitle, fontSize = 11.sp, color = VieColors.InkSecondary)
                    }
                    if (active) Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = VieColors.Jade)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = onApplyTune,
                colors = ButtonDefaults.buttonColors(containerColor = VieColors.Crimson),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f).height(46.dp),
            ) {
                Icon(Icons.Rounded.Bolt, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text(if (isVi) "Tối ưu 1 chạm" else "Apply Full Boost", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = onRestore,
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, VieColors.BorderStrong),
                modifier = Modifier.height(46.dp),
            ) {
                Text(if (isVi) "Khôi phục" else "Restore", color = VieColors.InkPrimary)
            }
        }
    }
}
