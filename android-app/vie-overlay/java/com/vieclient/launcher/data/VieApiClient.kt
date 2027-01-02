package com.vieclient.launcher.data

import android.content.Context
import android.net.Uri
import androidx.annotation.Keep
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.net.URLEncoder
import java.security.SecureRandom
import java.util.concurrent.TimeUnit

@Keep
@Serializable
data class VieLicense(
    val hasKey: Boolean = false,
    val tier: String = "none",
    val code: String = "",
    val plan: String = "",
    val expiresAt: String? = null,
    val hwidBound: Boolean = false,
)

@Keep
@Serializable
data class VieDiscordUser(
    val id: String = "",
    val username: String = "",
    val globalName: String? = null,
    val avatarUrl: String? = null,
)

@Keep
data class VieSession(
    val authenticated: Boolean = false,
    val user: VieDiscordUser? = null,
    val license: VieLicense? = null,
    val error: String? = null,
)

data class VieInstalledModInfo(
    val installed: Boolean = false,
    val filename: String? = null,
    val sizeBytes: Long = 0L,
    val tierHint: String = "none",
)

data class VieInstallResult(
    val filename: String,
    val tier: String,
    val keyCode: String,
)

@Keep
@Serializable
private data class VieStatusData(
    val user: VieDiscordUser? = null,
    val license: VieLicense? = null,
)

@Keep
@Serializable
private data class VieStatusResponse(
    val ok: Boolean = false,
    val message: String? = null,
    val data: VieStatusData? = null,
)

@Keep
@Serializable
private data class VieDownloadData(
    val url: String = "",
    val tier: String = "none",
    val keyCode: String = "",
)

@Keep
@Serializable
private data class VieDownloadResponse(
    val ok: Boolean = false,
    val message: String? = null,
    val data: VieDownloadData? = null,
)

/**
 * Talks to https://vieservices.top/v1/launcher/... using the same Discord OAuth2
 * implicit token flow and download-url API contract as Vie Launcher Desktop.
 */
class VieApiClient(
    private val context: Context,
    private val baseUrl: String = VIE_API_BASE,
) {
    private val prefs by lazy {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }
    private val json = Json { ignoreUnknownKeys = true }
    private val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    fun saveToken(token: String) {
        prefs.edit().putString(KEY_DISCORD_TOKEN, token).apply()
    }

    fun loadToken(): String = prefs.getString(KEY_DISCORD_TOKEN, "").orEmpty()

    fun clearToken() {
        prefs.edit().remove(KEY_DISCORD_TOKEN).apply()
    }

    fun generateOAuthState(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun buildDiscordOAuthUrl(state: String): String {
        val encRedirect = URLEncoder.encode(DISCORD_REDIRECT_URI, "UTF-8")
        val encScope = URLEncoder.encode("identify email guilds.join", "UTF-8")
        return "https://discord.com/api/oauth2/authorize" +
            "?client_id=$DISCORD_CLIENT_ID" +
            "&redirect_uri=$encRedirect" +
            "&response_type=token" +
            "&scope=$encScope" +
            "&state=$state"
    }

    /**
     * Parses Discord OAuth2 redirect URL (fragment or query params).
     * Returns null when URL is not the redirect target yet.
     */
    fun extractAccessTokenFromRedirect(rawUrl: String, expectedState: String): Result<String>? {
        if (!rawUrl.startsWith(DISCORD_REDIRECT_URI)) return null
        val hashIdx = rawUrl.indexOf('#')
        val queryIdx = rawUrl.indexOf('?')
        val rawParams = when {
            hashIdx >= 0 -> rawUrl.substring(hashIdx + 1)
            queryIdx >= 0 -> rawUrl.substring(queryIdx + 1)
            else -> ""
        }
        if (rawParams.isBlank()) return null

        val parsed = Uri.parse("https://localhost/?$rawParams")
        val error = parsed.getQueryParameter("error")
        if (!error.isNullOrBlank()) {
            val desc = parsed.getQueryParameter("error_description") ?: error
            return Result.failure(IllegalStateException(desc))
        }
        val token = parsed.getQueryParameter("access_token")
        if (token.isNullOrBlank()) return null
        val gotState = parsed.getQueryParameter("state")
        if (expectedState.isNotBlank() && gotState != expectedState) {
            return Result.failure(IllegalStateException("OAuth2 state mismatch"))
        }
        return Result.success(token)
    }

    suspend fun fetchStatus(token: String): VieSession = withContext(Dispatchers.IO) {
        if (token.isBlank()) return@withContext VieSession(authenticated = false)
        val req = Request.Builder()
            .url("$baseUrl/v1/launcher/status")
            .header("Authorization", "Bearer $token")
            .header("Accept", "application/json")
            .get()
            .build()
        runCatching {
            http.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (resp.code == 401) {
                    clearToken()
                    return@withContext VieSession(
                        authenticated = false,
                        error = "Discord session expired (HTTP 401)",
                    )
                }
                if (!resp.isSuccessful) {
                    return@withContext VieSession(
                        authenticated = false,
                        error = "HTTP ${resp.code}",
                    )
                }
                val parsed = json.decodeFromString(VieStatusResponse.serializer(), body)
                if (!parsed.ok || parsed.data == null) {
                    return@withContext VieSession(
                        authenticated = false,
                        error = parsed.message ?: "Invalid status response",
                    )
                }
                VieSession(
                    authenticated = true,
                    user = parsed.data.user,
                    license = parsed.data.license,
                )
            }
        }.getOrElse {
            VieSession(authenticated = false, error = it.message ?: "Network error")
        }
    }

    suspend fun claimFreeLicense(token: String): Pair<Boolean, String> = withContext(Dispatchers.IO) {
        if (token.isBlank()) return@withContext false to "Missing Discord token"
        val req = Request.Builder()
            .url("$baseUrl/v1/launcher/claim-free")
            .header("Authorization", "Bearer $token")
            .header("Accept", "application/json")
            .post("{}".toRequestBody(JSON_MEDIA_TYPE))
            .build()
        runCatching {
            http.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                val obj = runCatching { json.decodeFromString(JsonObject.serializer(), body) }.getOrNull()
                val ok = resp.isSuccessful && (obj?.get("ok")?.jsonPrimitive?.booleanOrNull == true)
                val msg = obj?.get("message")?.jsonPrimitive?.content
                    ?: if (ok) "Free license activated" else "HTTP ${resp.code}"
                ok to msg
            }
        }.getOrElse {
            false to (it.message ?: "Network error")
        }
    }

    fun getInstalledVieClient(gameDir: File): VieInstalledModInfo {
        val modsDir = File(gameDir, "mods")
        if (!modsDir.isDirectory) return VieInstalledModInfo(installed = false)
        val hit = modsDir.listFiles()?.firstOrNull {
            it.isFile && LOADER_JAR_REGEX.matches(it.name)
        } ?: return VieInstalledModInfo(installed = false)
        val upper = hit.name.uppercase()
        val tier = when {
            upper.contains("FREETAG") || upper.contains("-FREE-") -> "free"
            upper.contains("VIE-") -> "paid"
            else -> "none"
        }
        return VieInstalledModInfo(
            installed = true,
            filename = hit.name,
            sizeBytes = hit.length(),
            tierHint = tier,
        )
    }

    suspend fun installVieClient(token: String, gameDir: File): Result<VieInstallResult> =
        withContext(Dispatchers.IO) {
            runCatching {
                require(token.isNotBlank()) { "Please link Discord first." }
                val payload = """{"os":"android"}""".toRequestBody(JSON_MEDIA_TYPE)
                val urlReq = Request.Builder()
                    .url("$baseUrl/v1/launcher/download-url")
                    .header("Authorization", "Bearer $token")
                    .header("Accept", "application/json")
                    .post(payload)
                    .build()

                val downloadData = http.newCall(urlReq).execute().use { resp ->
                    val text = resp.body?.string().orEmpty()
                    val parsed = runCatching {
                        json.decodeFromString(VieDownloadResponse.serializer(), text)
                    }.getOrNull()
                    if (!resp.isSuccessful || parsed?.ok != true || parsed.data == null || parsed.data.url.isBlank()) {
                        error(parsed?.message ?: "Failed to obtain download URL (HTTP ${resp.code})")
                    }
                    parsed.data
                }

                val resolvedUrl = if (downloadData.url.startsWith("/")) {
                    "${baseUrl.trimEnd('/')}${downloadData.url}"
                } else {
                    downloadData.url
                }
                val fileReq = Request.Builder()
                    .url(resolvedUrl)
                    .get()
                    .build()

                http.newCall(fileReq).execute().use { resp ->
                    if (!resp.isSuccessful) {
                        error("Download failed (HTTP ${resp.code})")
                    }
                    val bytes = resp.body?.bytes() ?: error("Empty download response")
                    if (bytes.size < 10240
                        || bytes[0] != 0x50.toByte()
                        || bytes[1] != 0x4B.toByte()
                        || bytes[2] != 0x03.toByte()
                        || bytes[3] != 0x04.toByte()
                    ) {
                        error("Invalid JAR archive received from server")
                    }

                    val disp = resp.header("Content-Disposition").orEmpty()
                    val match = CONTENT_DISP_FILENAME.find(disp)
                    val fallbackKey = downloadData.keyCode.ifBlank { "latest" }
                    val rawName = match?.groupValues?.getOrNull(1)
                        ?: "vie-loader-android-$fallbackKey.jar"
                    val safeName = File(rawName).name.replace(Regex("[^a-zA-Z0-9._-]"), "_")

                    val modsDir = File(gameDir, "mods").apply { mkdirs() }
                    val tmpFile = File(modsDir, "$safeName.part")
                    tmpFile.writeBytes(bytes)

                    modsDir.listFiles()?.forEach { existing ->
                        if (existing.isFile && LOADER_JAR_REGEX.matches(existing.name) && existing.name != safeName) {
                            existing.delete()
                        }
                    }

                    val target = File(modsDir, safeName)
                    if (target.exists()) target.delete()
                    if (!tmpFile.renameTo(target)) {
                        tmpFile.copyTo(target, overwrite = true)
                        tmpFile.delete()
                    }

                    VieInstallResult(
                        filename = safeName,
                        tier = downloadData.tier,
                        keyCode = fallbackKey,
                    )
                }
            }
        }

    companion object {
        const val VIE_API_BASE = "https://vieservices.top"
        const val DISCORD_CLIENT_ID = "1498673769944711208"
        const val DISCORD_REDIRECT_URI = "https://vieservices.top/login"
        private const val PREFS_NAME = "vie_launcher_prefs"
        private const val KEY_DISCORD_TOKEN = "discord_access_token"
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
        private val LOADER_JAR_REGEX = Regex("""^vie-loader.*\.jar(\.disabled)?$""", RegexOption.IGNORE_CASE)
        private val CONTENT_DISP_FILENAME = Regex("""filename="([^"]+)"""", RegexOption.IGNORE_CASE)
    }
}
