package com.vieclient.launcher.viewmodel

import android.app.Application
import android.content.Intent
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vieclient.launcher.data.BoostPreset
import com.vieclient.launcher.data.MobileFpsTuner
import com.vieclient.launcher.data.MobileRenderer
import com.vieclient.launcher.data.VieApiClient
import com.vieclient.launcher.data.VieSession
import com.vieclient.launcher.nativebridge.AndroidHardwareInfo
import com.vieclient.launcher.nativebridge.AndroidTelemetry
import com.vieclient.launcher.nativebridge.VieBoostNative
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File

data class MobileInstance(
    val id: String,
    val name: String,
    val mcVersion: String,
    val loader: String,
    val ramMb: Int,
    val preset: BoostPreset,
    val renderer: MobileRenderer,
    val vieInstalled: Boolean = false,
)

data class VieUiState(
    val language: String = "vi",
    val soundFeedback: Boolean = true,
    val hardware: AndroidHardwareInfo = AndroidHardwareInfo(),
    val telemetry: AndroidTelemetry = AndroidTelemetry(),
    val jniLoaded: Boolean = VieBoostNative.isLoaded,
    val instances: List<MobileInstance> = listOf(
        MobileInstance(
            id = "vie-main",
            name = "Vie 1.21.11",
            mcVersion = "1.21.11",
            loader = "Fabric",
            ramMb = 3072,
            preset = BoostPreset.TURBO,
            renderer = MobileRenderer.MOBILEGLUES,
        ),
    ),
    val selectedInstanceId: String = "vie-main",
    val session: VieSession = VieSession(),
    val authToken: String = "",
    val statusMessage: String? = null,
    val busy: Boolean = false,
) {
    val activeInstance: MobileInstance
        get() = instances.firstOrNull { it.id == selectedInstanceId } ?: instances.first()
}

class VieLauncherViewModel(application: Application) : AndroidViewModel(application) {
    private val api = VieApiClient()
    private val _state = MutableStateFlow(VieUiState())
    val state: StateFlow<VieUiState> = _state.asStateFlow()

    init {
        val hw = VieBoostNative.probeHardware()
        _state.update { it.copy(hardware = hw, jniLoaded = VieBoostNative.isLoaded) }
        viewModelScope.launch {
            while (true) {
                val tm = VieBoostNative.sampleTelemetry()
                if (tm.ok) _state.update { it.copy(telemetry = tm) }
                delay(2400L)
            }
        }
    }

    fun selectInstance(id: String) {
        _state.update { it.copy(selectedInstanceId = id) }
    }

    fun createInstance(name: String, mcVersion: String, loader: String, ramMb: Int) {
        val id = "inst-${System.currentTimeMillis()}"
        val item = MobileInstance(
            id = id,
            name = name.ifBlank { "Vie $mcVersion" },
            mcVersion = mcVersion,
            loader = loader,
            ramMb = ramMb,
            preset = BoostPreset.COMPETITIVE,
            renderer = _state.value.activeInstance.renderer,
        )
        _state.update { it.copy(instances = it.instances + item, selectedInstanceId = id) }
    }

    fun setPreset(preset: BoostPreset) {
        _state.update { st ->
            st.copy(
                instances = st.instances.map {
                    if (it.id == st.selectedInstanceId) it.copy(preset = preset) else it
                },
            )
        }
    }

    fun setRenderer(renderer: MobileRenderer) {
        _state.update { st ->
            st.copy(
                instances = st.instances.map {
                    if (it.id == st.selectedInstanceId) it.copy(renderer = renderer) else it
                },
            )
        }
    }

    fun setLanguage(lang: String) {
        _state.update { it.copy(language = lang) }
    }

    fun setSoundFeedback(enabled: Boolean) {
        _state.update { it.copy(soundFeedback = enabled) }
    }

    fun clearStatus() {
        _state.update { it.copy(statusMessage = null) }
    }

    fun applyFullStackTune() {
        val inst = _state.value.activeInstance
        val gameDir = File(getApplication<Application>().filesDir, "instances/${inst.id}")
        val boosted = VieBoostNative.boostCurrentThread(true)
        val report = MobileFpsTuner.tune(gameDir, inst.preset)
        val isVi = _state.value.language == "vi"
        _state.update {
            it.copy(
                statusMessage = if (isVi) {
                    "Đã tối ưu ${report.filesTuned.size} tệp cấu hình (${inst.preset.labelVi})${if (boosted) " + ưu tiên JNI" else ""}."
                } else {
                    "Tuned ${report.filesTuned.size} config files (${inst.preset.labelEn})${if (boosted) " + JNI priority" else ""}."
                },
            )
        }
    }

    fun restoreConfigs() {
        val inst = _state.value.activeInstance
        val gameDir = File(getApplication<Application>().filesDir, "instances/${inst.id}")
        val report = MobileFpsTuner.restore(gameDir)
        val isVi = _state.value.language == "vi"
        _state.update {
            it.copy(
                statusMessage = if (isVi) {
                    "Đã khôi phục ${report.filesTuned.size} tệp sao lưu."
                } else {
                    "Restored ${report.filesTuned.size} backup files."
                },
            )
        }
    }

    fun startDiscordOAuth() {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(api.discordOAuthUrl())).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { getApplication<Application>().startActivity(intent) }
    }

    fun handleOAuthCallback(uri: Uri?) {
        val token = uri?.getQueryParameter("token") ?: return
        _state.update { it.copy(authToken = token, busy = true) }
        viewModelScope.launch {
            val sess = api.fetchSession(token)
            _state.update { it.copy(session = sess, busy = false) }
        }
    }

    fun refreshSession() {
        val token = _state.value.authToken
        if (token.isBlank()) return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            val sess = api.fetchSession(token)
            _state.update { it.copy(session = sess, busy = false) }
        }
    }

    fun installVieClientAndroid() {
        val token = _state.value.authToken
        val inst = _state.value.activeInstance
        if (token.isBlank() || inst.loader != "Fabric") return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            val modsDir = File(getApplication<Application>().filesDir, "instances/${inst.id}/mods")
            val result = api.downloadAndroidLoader(token, modsDir)
            val isVi = _state.value.language == "vi"
            _state.update { st ->
                if (result.isSuccess) {
                    st.copy(
                        busy = false,
                        instances = st.instances.map {
                            if (it.id == inst.id) it.copy(vieInstalled = true) else it
                        },
                        statusMessage = if (isVi) "Đã cài Vie Client (arm64-v8a)." else "Installed Vie Client (arm64-v8a).",
                    )
                } else {
                    st.copy(
                        busy = false,
                        statusMessage = result.exceptionOrNull()?.message ?: "Install error",
                    )
                }
            }
        }
    }
}
