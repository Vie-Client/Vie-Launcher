package com.vieclient.launcher.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.TimeUnit

@Serializable
data class VieLicense(
    val hasKey: Boolean = false,
    val tier: String = "none",
    val code: String = "",
    val plan: String = "",
    val expiresAt: String? = null,
    val hwidBound: Boolean = false,
)

@Serializable
data class VieDiscordUser(
    val id: String = "",
    val username: String = "",
    val globalName: String? = null,
    val avatarUrl: String? = null,
)

@Serializable
data class VieSession(
    val authenticated: Boolean = false,
    val user: VieDiscordUser? = null,
    val license: VieLicense? = null,
    val error: String? = null,
)

/**
 * Talks to https://vieservices.top/v1/launcher/... for Discord OAuth2 verification,
 * Free/Paid license sync, and android/arm64 Vie Client loader JAR delivery.
 */
class VieApiClient(
    private val baseUrl: String = "https://vieservices.top",
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    fun discordOAuthUrl(): String =
        "$baseUrl/v1/launcher/auth/discord?platform=android&redirect=vielauncher://oauth/callback"

    suspend fun fetchSession(token: String): VieSession = withContext(Dispatchers.IO) {
        if (token.isBlank()) return@withContext VieSession(authenticated = false)
        val req = Request.Builder()
            .url("$baseUrl/v1/launcher/session")
            .header("Authorization", "Bearer $token")
            .get()
            .build()
        runCatching {
            http.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    return@withContext VieSession(authenticated = false, error = "HTTP ${resp.code}")
                }
                val body = resp.body?.string().orEmpty()
                json.decodeFromString(VieSession.serializer(), body)
            }
        }.getOrElse {
            VieSession(authenticated = false, error = it.message ?: "Network error")
        }
    }

    suspend fun downloadAndroidLoader(token: String, modsDir: File): Result<File> =
        withContext(Dispatchers.IO) {
            runCatching {
                modsDir.mkdirs()
                val req = Request.Builder()
                    .url("$baseUrl/v1/launcher/download/loader?platform=android&arch=arm64")
                    .header("Authorization", "Bearer $token")
                    .get()
                    .build()
                http.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) error("Download failed (HTTP ${resp.code})")
                    val out = File(modsDir, "vie-loader-android.jar")
                    resp.body?.byteStream()?.use { input ->
                        out.outputStream().use { output -> input.copyTo(output) }
                    } ?: error("Empty response body")
                    out
                }
            }
        }
}
