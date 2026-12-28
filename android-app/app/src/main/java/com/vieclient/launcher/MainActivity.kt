package com.vieclient.launcher

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.vieclient.launcher.ui.screens.*
import com.vieclient.launcher.ui.theme.VieColors
import com.vieclient.launcher.ui.theme.VieLauncherTheme
import com.vieclient.launcher.viewmodel.VieLauncherViewModel

private enum class MobileTab(val icon: ImageVector, val labelVi: String, val labelEn: String) {
    HOME(Icons.Rounded.Home, "Trang chủ", "Home"),
    VIE(Icons.Rounded.AutoAwesome, "Vie", "Vie"),
    INSTANCES(Icons.Rounded.Layers, "Hồ sơ", "Profiles"),
    BOOST(Icons.Rounded.Speed, "FPS", "Boost"),
    SETTINGS(Icons.Rounded.Settings, "Cài đặt", "Settings"),
}

class MainActivity : ComponentActivity() {
    private val vm: VieLauncherViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        vm.handleOAuthCallback(intent?.data)

        setContent {
            VieLauncherTheme {
                val state by vm.state.collectAsState()
                var currentTab by remember { mutableStateOf(MobileTab.HOME) }
                val snackbarHostState = remember { SnackbarHostState() }
                val isVi = state.language == "vi"

                LaunchedEffect(state.statusMessage) {
                    val msg = state.statusMessage ?: return@LaunchedEffect
                    snackbarHostState.showSnackbar(msg)
                    vm.clearStatus()
                }

                Scaffold(
                    containerColor = VieColors.BgBase,
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    bottomBar = {
                        NavigationBar(containerColor = VieColors.BgChrome) {
                            MobileTab.entries.forEach { tab ->
                                val selected = currentTab == tab
                                NavigationBarItem(
                                    selected = selected,
                                    onClick = { currentTab = tab },
                                    icon = { Icon(tab.icon, contentDescription = null) },
                                    label = { Text(if (isVi) tab.labelVi else tab.labelEn) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = VieColors.BronzeBright,
                                        selectedTextColor = VieColors.BronzeBright,
                                        indicatorColor = VieColors.BronzeSoft,
                                        unselectedIconColor = VieColors.InkMuted,
                                        unselectedTextColor = VieColors.InkMuted,
                                    ),
                                )
                            }
                        }
                    },
                ) { innerPadding ->
                    Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                        AnimatedContent(
                            targetState = currentTab,
                            transitionSpec = { fadeIn() togetherWith fadeOut() },
                            label = "tabSwitch",
                        ) { tab ->
                            when (tab) {
                                MobileTab.HOME -> HomeScreen(
                                    state = state,
                                    onSelectPreset = vm::setPreset,
                                    onLaunchBoost = vm::applyFullStackTune,
                                    onOpenVie = { currentTab = MobileTab.VIE },
                                )
                                MobileTab.VIE -> VieClientScreen(
                                    state = state,
                                    onLoginDiscord = vm::startDiscordOAuth,
                                    onRefresh = vm::refreshSession,
                                    onInstallVie = vm::installVieClientAndroid,
                                )
                                MobileTab.INSTANCES -> InstancesScreen(
                                    state = state,
                                    onSelect = vm::selectInstance,
                                    onCreate = vm::createInstance,
                                )
                                MobileTab.BOOST -> BoostDeckScreen(
                                    state = state,
                                    onSelectPreset = vm::setPreset,
                                    onSelectRenderer = vm::setRenderer,
                                    onApplyTune = vm::applyFullStackTune,
                                    onRestore = vm::restoreConfigs,
                                )
                                MobileTab.SETTINGS -> SettingsScreen(
                                    state = state,
                                    onLanguageChange = vm::setLanguage,
                                    onSoundChange = vm::setSoundFeedback,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        vm.handleOAuthCallback(intent.data)
    }
}
