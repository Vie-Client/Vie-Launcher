package com.vieclient.launcher.nativebridge

import androidx.annotation.Keep
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Keep
@Serializable
data class AndroidHardwareInfo(
    val ok: Boolean = false,
    val logicalCores: Int = Runtime.getRuntime().availableProcessors(),
    val physicalCores: Int = Runtime.getRuntime().availableProcessors(),
    val totalRamMb: Long = 0L,
    val availRamMb: Long = 0L,
    val osName: String = "Android",
    val arch: String = "arm64-v8a",
)

@Keep
@Serializable
data class AndroidTelemetry(
    val ok: Boolean = false,
    val cpuLoadPct: Double = 0.0,
    val totalRamMb: Long = 0L,
    val availRamMb: Long = 0L,
    val usedRamMb: Long = 0L,
    val gameRamMb: Long = 0L,
    val gamePid: Int = 0,
)

/**
 * JNI bridge for libvie_boost_jni.so (arm64-v8a, RegisterNatives).
 */
@Keep
object VieBoostNative {
    private val json = Json { ignoreUnknownKeys = true }

    val isLoaded: Boolean = try {
        System.loadLibrary("vie_boost_jni")
        true
    } catch (_: UnsatisfiedLinkError) {
        false
    }

    @JvmStatic
    private external fun nativeProbeHardwareJson(): String

    @JvmStatic
    private external fun nativeSampleTelemetryJson(): String

    @JvmStatic
    private external fun nativeBoostCurrentThread(highPrio: Int): Int

    @JvmStatic
    private external fun nativeSha1File(path: String): String?

    fun probeHardware(): AndroidHardwareInfo {
        if (!isLoaded) return AndroidHardwareInfo(ok = false)
        return runCatching {
            json.decodeFromString(AndroidHardwareInfo.serializer(), nativeProbeHardwareJson())
        }.getOrElse { AndroidHardwareInfo(ok = false) }
    }

    fun sampleTelemetry(): AndroidTelemetry {
        if (!isLoaded) return AndroidTelemetry(ok = false)
        return runCatching {
            json.decodeFromString(AndroidTelemetry.serializer(), nativeSampleTelemetryJson())
        }.getOrElse { AndroidTelemetry(ok = false) }
    }

    fun boostCurrentThread(highPriority: Boolean): Boolean {
        if (!isLoaded) return false
        return runCatching { nativeBoostCurrentThread(if (highPriority) 1 else 0) == 0 }.getOrDefault(false)
    }

    fun sha1File(path: String): String? {
        if (!isLoaded) return null
        return runCatching { nativeSha1File(path) }.getOrNull()
    }
}
