package com.vieclient.launcher.ui

import android.annotation.SuppressLint
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.movtery.zalithlauncher.R
import com.movtery.zalithlauncher.game.addons.modloader.ModLoader
import com.movtery.zalithlauncher.game.version.installed.VersionsManager
import com.vieclient.launcher.data.BoostPreset
import com.vieclient.launcher.data.MobileFpsTuner
import com.vieclient.launcher.data.VieApiClient
import com.vieclient.launcher.data.VieInstalledModInfo
import com.vieclient.launcher.data.VieSession
import com.vieclient.launcher.nativebridge.AndroidHardwareInfo
import com.vieclient.launcher.nativebridge.AndroidTelemetry
import com.vieclient.launcher.nativebridge.VieBoostNative
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

private val VieCrimson = Color(0xFFDC2626)
private val VieBronze = Color(0xFFD99B52)
private val VieBronzeBright = Color(0xFFF0BE78)
private val VieJade = Color(0xFF22C55E)
private val VieDarkCard = Color(0xFF141318)
private val VieDarkWell = Color(0xFF0E0D12)
private val VieBorder = Color(0x33FFFFFF)

@Composable
fun VieClientOverlayScreen(
    onNavigateToDownload: () -> Unit,
    onShowToast: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember(context) { VieApiClient(context) }
    val isVi = remember { Locale.getDefault().language.equals("vi", ignoreCase = true) }

    val currentVersion by VersionsManager.currentVersion.collectAsStateWithLifecycle()
    val gameDir = remember(currentVersion) { currentVersion?.getGameDir() }
    val loaderSummary = remember(currentVersion) {
        currentVersion?.getVersionInfo()?.primaryLoader?.let { "${it.loader.displayName} ${it.version}" }
    }
    val isFabric = remember(currentVersion) {
        val info = currentVersion?.getVersionInfo()
        val hasFabricLoader = info?.hasLoader(ModLoader.FABRIC) == true
            || info?.hasLoader(ModLoader.LEGACY_FABRIC) == true
        val vName = currentVersion?.getVersionName()?.lowercase(Locale.ROOT).orEmpty()
        hasFabricLoader || vName.contains("fabric")
    }

    var token by remember { mutableStateOf(api.loadToken()) }
    var session by remember { mutableStateOf(VieSession()) }
    var busy by remember { mutableStateOf(false) }
    var showOAuthDialog by remember { mutableStateOf(false) }
    var oauthState by remember { mutableStateOf("") }
    var installedInfo by remember { mutableStateOf(VieInstalledModInfo()) }
    var selectedPreset by remember { mutableStateOf(BoostPreset.TURBO) }
    var hardware by remember { mutableStateOf(AndroidHardwareInfo()) }
    var telemetry by remember { mutableStateOf(AndroidTelemetry()) }

    fun refreshInstalled() {
        installedInfo = gameDir?.let { api.getInstalledVieClient(it) } ?: VieInstalledModInfo()
    }

    fun refreshStatus(tok: String) {
        if (tok.isBlank()) {
            session = VieSession()
            return
        }
        busy = true
        scope.launch {
            val s = api.fetchStatus(tok)
            session = s
            if (!s.authenticated && s.error?.contains("401") == true) {
                token = ""
            }
            busy = false
        }
    }

    LaunchedEffect(Unit) {
        hardware = VieBoostNative.probeHardware()
        if (token.isNotBlank()) {
            refreshStatus(token)
        }
        while (true) {
            val tm = VieBoostNative.sampleTelemetry()
            if (tm.ok) telemetry = tm
            delay(2400L)
        }
    }

    LaunchedEffect(gameDir) {
        refreshInstalled()
    }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Left Column: Vie Client Account & Installer
        Column(
            modifier = Modifier
                .weight(1.1f)
                .fillMaxHeight()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Header Card
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VieDarkCard,
                border = BorderStroke(1.dp, VieBronze.copy(alpha = 0.35f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Box(
                    modifier = Modifier
                        .background(
                            Brush.linearGradient(
                                listOf(
                                    VieCrimson.copy(alpha = 0.22f),
                                    VieDarkCard,
                                    VieBronze.copy(alpha = 0.14f),
                                ),
                            ),
                        )
                        .padding(14.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Image(
                            painter = painterResource(R.drawable.vie_logo),
                            contentDescription = "Vie Client",
                            modifier = Modifier.size(38.dp),
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isVi) "Vie Client · arm64-v8a" else "Vie Client · arm64-v8a",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                            )
                            Text(
                                text = if (isVi) {
                                    "Đồng bộ tài khoản Discord, cài đặt và tối ưu trên nền Zalith 2."
                                } else {
                                    "Discord sync, one-tap install, and native boost powered by Zalith 2."
                                },
                                fontSize = 11.5.sp,
                                color = Color(0xFFB8B8C2),
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        VieStatusChip(
                            label = when (session.license?.tier) {
                                "paid" -> "PAID"
                                "free" -> "FREE"
                                else -> "SYNC"
                            },
                            color = when (session.license?.tier) {
                                "paid" -> VieBronzeBright
                                "free" -> VieJade
                                else -> Color(0xFF9E9EAB)
                            },
                        )
                    }
                }
            }

            // Active Instance Card
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = VieDarkCard,
                border = BorderStroke(1.dp, VieBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = if (isVi) "Phiên bản đang chọn" else "Selected Instance",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = VieBronzeBright,
                    )
                    val ver = currentVersion
                    if (ver == null) {
                        Text(
                            text = if (isVi) {
                                "Chưa có phiên bản Minecraft nào. Hãy tải Fabric 1.21.11 trước khi cài Vie Client."
                            } else {
                                "No Minecraft version installed yet. Download Fabric 1.21.11 before installing Vie Client."
                            },
                            fontSize = 12.sp,
                            color = Color(0xFFC4C4CE),
                        )
                        Button(
                            onClick = onNavigateToDownload,
                            colors = ButtonDefaults.buttonColors(containerColor = VieCrimson),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth().height(38.dp),
                        ) {
                            Text(
                                text = if (isVi) "Tải Minecraft / Fabric 1.21.11" else "Install Minecraft / Fabric 1.21.11",
                                color = Color.White,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 12.5.sp,
                            )
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = ver.getVersionName(),
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = buildString {
                                        append(loaderSummary ?: "Vanilla")
                                        append(" · ")
                                        if (installedInfo.installed) {
                                            append(if (isVi) "Đã cài Vie" else "Vie installed")
                                            if (installedInfo.tierHint != "none") {
                                                append(" (${installedInfo.tierHint.uppercase(Locale.ROOT)})")
                                            }
                                        } else {
                                            append(if (isVi) "Chưa cài Vie" else "Vie not installed")
                                        }
                                    },
                                    fontSize = 11.5.sp,
                                    color = if (installedInfo.installed) VieJade else Color(0xFFA0A0AE),
                                )
                            }
                            if (!isFabric) {
                                VieStatusChip(
                                    label = if (isVi) "Cần Fabric" else "Needs Fabric",
                                    color = Color(0xFFF59E0B),
                                )
                            }
                        }
                    }
                }
            }

            // Discord & Install Card
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = VieDarkCard,
                border = BorderStroke(1.dp, VieBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (!session.authenticated) {
                        Text(
                            text = if (isVi) "Liên kết Discord để đồng bộ bản quyền Free / Paid" else "Link Discord to sync Free / Paid access",
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color.White,
                        )
                        if (!session.error.isNullOrBlank()) {
                            Text(
                                text = session.error.orEmpty(),
                                fontSize = 11.sp,
                                color = Color(0xFFF87171),
                            )
                        }
                        Button(
                            onClick = {
                                oauthState = api.generateOAuthState()
                                showOAuthDialog = true
                            },
                            enabled = !busy,
                            colors = ButtonDefaults.buttonColors(containerColor = VieBronze),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth().height(40.dp),
                        ) {
                            Text(
                                text = if (isVi) "Đăng nhập Discord" else "Sign in with Discord",
                                color = Color(0xFF0A0A0D),
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                            )
                        }
                    } else {
                        val displayName = session.user?.globalName ?: session.user?.username ?: "Discord"
                        val tier = session.license?.tier ?: "none"
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(displayName, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color.White)
                                Text(
                                    text = when (tier) {
                                        "paid" -> "Vie PAID · ${session.license?.code.orEmpty()}"
                                        "free" -> "Vie FREE · ${session.license?.code.orEmpty()}"
                                        else -> if (isVi) "Chưa có key hoạt động" else "No active license yet"
                                    },
                                    fontSize = 11.5.sp,
                                    color = if (tier == "paid") VieBronzeBright else Color(0xFFA8A8B4),
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                TextButton(onClick = { refreshStatus(token) }, enabled = !busy) {
                                    Text(if (isVi) "Làm mới" else "Refresh", color = VieBronzeBright, fontSize = 11.5.sp)
                                }
                                TextButton(
                                    onClick = {
                                        api.clearToken()
                                        token = ""
                                        session = VieSession()
                                    },
                                    enabled = !busy,
                                ) {
                                    Text(if (isVi) "Đăng xuất" else "Logout", color = Color(0xFFF87171), fontSize = 11.5.sp)
                                }
                            }
                        }

                        if (tier == "none") {
                            Button(
                                onClick = {
                                    busy = true
                                    scope.launch {
                                        val (ok, msg) = api.claimFreeLicense(token)
                                        onShowToast(msg)
                                        if (ok) {
                                            session = api.fetchStatus(token)
                                        }
                                        busy = false
                                    }
                                },
                                enabled = !busy,
                                colors = ButtonDefaults.buttonColors(containerColor = VieBronze),
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.fillMaxWidth().height(38.dp),
                            ) {
                                Text(
                                    text = if (isVi) "Nhận bản quyền Miễn phí" else "Claim Free License",
                                    color = Color(0xFF0A0A0D),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.5.sp,
                                )
                            }
                        } else {
                            Button(
                                onClick = {
                                    val targetDir = gameDir ?: return@Button
                                    busy = true
                                    scope.launch {
                                        val res = api.installVieClient(token, targetDir)
                                        busy = false
                                        res.onSuccess { info ->
                                            refreshInstalled()
                                            onShowToast(
                                                if (isVi) {
                                                    "Đã cài ${info.filename} (${info.tier.uppercase(Locale.ROOT)})."
                                                } else {
                                                    "Installed ${info.filename} (${info.tier.uppercase(Locale.ROOT)})."
                                                },
                                            )
                                        }.onFailure { err ->
                                            onShowToast(err.message ?: "Install failed")
                                        }
                                    }
                                },
                                enabled = !busy && gameDir != null && isFabric,
                                colors = ButtonDefaults.buttonColors(containerColor = VieCrimson),
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.fillMaxWidth().height(40.dp),
                            ) {
                                Text(
                                    text = if (installedInfo.installed) {
                                        if (isVi) "Cài lại Vie Client (arm64)" else "Reinstall Vie Client (arm64)"
                                    } else {
                                        if (isVi) "Cài Vie Client (arm64)" else "Install Vie Client (arm64)"
                                    },
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.5.sp,
                                )
                            }
                        }
                    }
                }
            }
        }

        // Right Column: Native C11 Boost Deck
        Column(
            modifier = Modifier
                .weight(0.9f)
                .fillMaxHeight()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = VieDarkCard,
                border = BorderStroke(1.dp, VieBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (isVi) "Tối ưu FPS" else "FPS Boost Deck",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                        )
                        VieStatusChip(
                            label = if (VieBoostNative.isLoaded) "JNI 16KB" else "JVM",
                            color = if (VieBoostNative.isLoaded) VieJade else Color(0xFF9E9EAB),
                        )
                    }

                    val availGb = when {
                        telemetry.availRamMb > 0 -> String.format(Locale.US, "%.1f GB", telemetry.availRamMb / 1024.0)
                        hardware.availRamMb > 0 -> String.format(Locale.US, "%.1f GB", hardware.availRamMb / 1024.0)
                        else -> "--"
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(VieDarkWell)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        TelemetryCell("CPU", "${telemetry.cpuLoadPct.toInt()}%")
                        TelemetryCell(if (isVi) "RAM trống" else "Free RAM", availGb)
                        TelemetryCell(if (isVi) "Nhân" else "Cores", "${hardware.logicalCores}")
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        BoostPreset.entries.chunked(2).forEach { pair ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                pair.forEach { preset ->
                                    val selected = selectedPreset == preset
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (selected) VieBronze.copy(alpha = 0.20f) else VieDarkWell,
                                        border = BorderStroke(
                                            1.dp,
                                            if (selected) VieBronze else VieBorder,
                                        ),
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable { selectedPreset = preset },
                                    ) {
                                        Column(modifier = Modifier.padding(10.dp)) {
                                            Text(
                                                text = if (isVi) preset.labelVi else preset.labelEn,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (selected) VieBronzeBright else Color.White,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Text(
                                                text = "Score ${preset.score}",
                                                fontSize = 10.sp,
                                                color = Color(0xFF9C9CA8),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Button(
                            onClick = {
                                val targetDir = gameDir
                                if (targetDir == null) {
                                    onShowToast(
                                        if (isVi) "Hãy chọn hoặc tải một phiên bản Minecraft trước." else "Select or download a Minecraft version first.",
                                    )
                                    return@Button
                                }
                                val boosted = VieBoostNative.boostCurrentThread(true)
                                val report = MobileFpsTuner.tune(targetDir, selectedPreset)
                                onShowToast(
                                    if (isVi) {
                                        "Đã tối ưu ${report.filesTuned.size} tệp (${selectedPreset.labelVi})${if (boosted) " + JNI" else ""}."
                                    } else {
                                        "Tuned ${report.filesTuned.size} files (${selectedPreset.labelEn})${if (boosted) " + JNI" else ""}."
                                    },
                                )
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = VieCrimson),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f).height(40.dp),
                        ) {
                            Text(
                                text = if (isVi) "Áp dụng tối ưu" else "Apply Boost",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.5.sp,
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                val targetDir = gameDir ?: return@OutlinedButton
                                val report = MobileFpsTuner.restore(targetDir)
                                onShowToast(
                                    if (isVi) {
                                        "Đã khôi phục ${report.filesTuned.size} tệp sao lưu."
                                    } else {
                                        "Restored ${report.filesTuned.size} backup files."
                                    },
                                )
                            },
                            enabled = gameDir != null,
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, VieBorder),
                            modifier = Modifier.height(40.dp),
                        ) {
                            Text(
                                text = if (isVi) "Khôi phục" else "Restore",
                                color = Color(0xFFD0D0DA),
                                fontSize = 12.sp,
                            )
                        }
                    }
                }
            }
        }
    }

    if (showOAuthDialog) {
        DiscordOAuthDialog(
            authUrl = api.buildDiscordOAuthUrl(oauthState),
            expectedState = oauthState,
            api = api,
            onDismiss = { showOAuthDialog = false },
            onToken = { captured ->
                showOAuthDialog = false
                api.saveToken(captured)
                token = captured
                refreshStatus(captured)
            },
            onError = { err ->
                showOAuthDialog = false
                onShowToast(err)
            },
        )
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun DiscordOAuthDialog(
    authUrl: String,
    expectedState: String,
    api: VieApiClient,
    onDismiss: () -> Unit,
    onToken: (String) -> Unit,
    onError: (String) -> Unit,
) {
    var handled by remember { mutableStateOf(false) }

    fun inspect(url: String?): Boolean {
        if (handled || url.isNullOrBlank()) return false
        val parsed = api.extractAccessTokenFromRedirect(url, expectedState) ?: return false
        handled = true
        parsed.onSuccess(onToken).onFailure { onError(it.message ?: "Discord OAuth2 error") }
        return true
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = VieDarkCard,
            modifier = Modifier
                .fillMaxWidth(0.82f)
                .fillMaxHeight(0.88f),
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Discord Login — Vie Client", fontWeight = FontWeight.Bold, color = Color.White, fontSize = 14.sp)
                    TextButton(onClick = onDismiss) {
                        Text("Close", color = VieBronzeBright)
                    }
                }
                AndroidView(
                    modifier = Modifier.fillMaxWidth().weight(1f),
                    factory = { ctx ->
                        WebView(ctx).apply {
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                    return inspect(request?.url?.toString())
                                }

                                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                                    inspect(url)
                                }

                                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                                    inspect(url)
                                }
                            }
                            loadUrl(authUrl)
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun VieStatusChip(label: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = color.copy(alpha = 0.16f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.45f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(color),
            )
            Text(
                text = label,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = color,
            )
        }
    }
}

@Composable
private fun TelemetryCell(label: String, value: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, fontSize = 10.sp, color = Color(0xFF9C9CA8))
        Text(value, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = VieJade)
    }
}
