package com.vieclient.launcher.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vieclient.launcher.R
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.viewmodel.VieUiState

@Composable
fun VieClientScreen(
    state: VieUiState,
    onLoginDiscord: () -> Unit,
    onRefresh: () -> Unit,
    onInstallVie: () -> Unit,
) {
    val isVi = state.language == "vi"
    val sess = state.session
    val tier = sess.license?.tier ?: "none"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            text = if (isVi) "Bản quyền & Cài đặt Vie Client" else "Vie Client License & Install",
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = VieColors.InkPrimary,
        )
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = VieColors.BgSurface,
            border = BorderStroke(1.dp, VieColors.Bronze.copy(alpha = 0.35f)),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Image(
                        painter = painterResource(id = R.drawable.vie_logo),
                        contentDescription = "Vie Client",
                        modifier = Modifier.size(40.dp),
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (sess.authenticated) {
                                sess.user?.globalName ?: sess.user?.username ?: "Discord User"
                            } else {
                                if (isVi) "Chưa liên kết Discord" else "Discord not linked"
                            },
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = VieColors.InkPrimary,
                        )
                        Text(
                            text = when (tier) {
                                "paid" -> "Vie PAID · android/arm64"
                                "free" -> "Vie FREE · android/arm64"
                                else -> if (isVi) "Đồng bộ bản quyền Free & Paid" else "Sync Free & Paid access"
                            },
                            fontSize = 12.sp,
                            color = if (tier == "paid") VieColors.BronzeBright else VieColors.InkSecondary,
                        )
                    }
                    if (sess.authenticated) {
                        IconButton(onClick = onRefresh) {
                            Icon(Icons.Rounded.Refresh, contentDescription = null, tint = VieColors.InkSecondary)
                        }
                    }
                }

                if (!sess.authenticated) {
                    Button(
                        onClick = onLoginDiscord,
                        colors = ButtonDefaults.buttonColors(containerColor = VieColors.Bronze),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().height(44.dp),
                    ) {
                        Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = VieColors.BgBase)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (isVi) "Đăng nhập Discord" else "Sign in with Discord",
                            color = VieColors.BgBase,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                } else {
                    Button(
                        onClick = onInstallVie,
                        enabled = !state.busy && state.activeInstance.loader == "Fabric",
                        colors = ButtonDefaults.buttonColors(containerColor = VieColors.Crimson),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth().height(44.dp),
                    ) {
                        Icon(Icons.Rounded.Download, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (state.activeInstance.vieInstalled) {
                                if (isVi) "Cài lại Vie Client (arm64)" else "Reinstall Vie Client (arm64)"
                            } else {
                                if (isVi) "Cài Vie Client vào ${state.activeInstance.name}" else "Install Vie Client to ${state.activeInstance.name}"
                            },
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
        BenefitRow(if (isVi) "Tự động phân luồng gói Free & Paid" else "Automatic Free & Paid tier delivery")
        BenefitRow(if (isVi) "Bản build native android/arm64-v8a tối ưu" else "Native android/arm64-v8a optimized loader")
        BenefitRow(if (isVi) "Tương thích Zalith / PojavLauncher 1.21.11" else "Compatible with Zalith / PojavLauncher 1.21.11")
    }
}

@Composable
private fun BenefitRow(text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = VieColors.Jade, modifier = Modifier.size(18.dp))
        Text(text, fontSize = 13.sp, color = VieColors.InkSecondary)
    }
}
