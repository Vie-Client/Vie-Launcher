package com.vieclient.launcher.data

import java.io.File

enum class MobileRenderer(val label: String, val subtitle: String, val envFlag: String) {
    MOBILEGLUES("MobileGlues", "OpenGL 4.0 · Adreno & Mali", "opengles3_mobileglues"),
    ZINK("Zink", "Vulkan Wrapper · High FPS", "vulkan_zink"),
    ANGLE("ANGLE", "GLES 3.x Compat · Stable", "opengles3_angle"),
}

enum class BoostPreset(val id: String, val labelVi: String, val labelEn: String, val score: Int) {
    TURBO("turbo", "Siêu Tốc PvP", "Turbo PvP", 98),
    COMPETITIVE("competitive", "Thi Đấu FPS", "Competitive", 90),
    BALANCED("balanced", "Cân Bằng", "Balanced", 76),
    LOW_END("low_end", "Máy Yếu", "Low-End", 84),
}

data class MobileTuneReport(
    val ok: Boolean,
    val preset: BoostPreset,
    val filesTuned: List<String>,
    val restored: Boolean = false,
)

/**
 * 6-file Minecraft/Fabric FPS config tuner with reversible .vie.bak backup.
 * Mirrors the desktop Rust vie_rust_engine tuning contract for Android mobile launchers.
 */
object MobileFpsTuner {
    private val CONFIG_PATHS = listOf(
        "options.txt",
        "config/sodium-options.json",
        "config/immediatelyfast.json",
        "config/entityculling.json",
        "config/badoptimizations.txt",
        "config/moreculling.toml",
    )

    fun tune(gameDir: File, preset: BoostPreset): MobileTuneReport {
        gameDir.mkdirs()
        File(gameDir, "config").mkdirs()

        val tuned = mutableListOf<String>()
        val renderDist = when (preset) {
            BoostPreset.TURBO -> 6
            BoostPreset.COMPETITIVE -> 8
            BoostPreset.BALANCED -> 10
            BoostPreset.LOW_END -> 5
        }
        val simDist = when (preset) {
            BoostPreset.TURBO -> 5
            BoostPreset.COMPETITIVE -> 6
            BoostPreset.BALANCED -> 8
            BoostPreset.LOW_END -> 4
        }
        val particles = if (preset == BoostPreset.BALANCED) 1 else 2

        val optionsFile = File(gameDir, "options.txt")
        backupOnce(optionsFile)
        updateOptionsTxt(
            optionsFile,
            mapOf(
                "enableVsync" to "false",
                "maxFps" to "260",
                "renderDistance" to renderDist.toString(),
                "simulationDistance" to simDist.toString(),
                "particles" to particles.toString(),
                "graphicsMode" to "0",
                "entityShadows" to "false",
                "biomeBlendRadius" to if (preset == BoostPreset.BALANCED) "1" else "0",
            ),
        )
        tuned.add("options.txt")

        writeConfig(gameDir, "config/sodium-options.json", """
            {
              "quality": { "clouds_quality": "OFF", "weather_quality": "FAST", "enable_vignette": false },
              "performance": { "chunk_builder_threads": 2, "always_defer_chunk_updates_v2": true, "use_block_face_culling": true, "use_entity_culling": true, "use_no_error_g_l_context": true }
            }
        """.trimIndent(), tuned)

        writeConfig(gameDir, "config/immediatelyfast.json", """
            {
              "font_atlas_resizing": true,
              "hud_batching": true,
              "fast_text_lookup": true,
              "experimental_disable_error_checking": ${preset == BoostPreset.TURBO}
            }
        """.trimIndent(), tuned)

        writeConfig(gameDir, "config/entityculling.json", """
            {
              "tracingDistance": ${if (preset == BoostPreset.TURBO) 48 else 64},
              "skipHiddenTiles": true,
              "tickCulling": true
            }
        """.trimIndent(), tuned)

        writeConfig(gameDir, "config/badoptimizations.txt", """
            enable_lightmap_caching=true
            enable_skycolor_caching=true
            enable_block_entity_renderer_caching=true
            enable_toast_optimizations=true
        """.trimIndent(), tuned)

        writeConfig(gameDir, "config/moreculling.toml", """
            enableSodiumMenu = true
            useBlockStateCulling = true
            useCustomItemFrameRenderer = true
            leavesCullingMode = "${if (preset == BoostPreset.TURBO) "FAST" else "GAP"}"
        """.trimIndent(), tuned)

        return MobileTuneReport(ok = true, preset = preset, filesTuned = tuned)
    }

    fun restore(gameDir: File): MobileTuneReport {
        val restoredFiles = mutableListOf<String>()
        for (rel in CONFIG_PATHS) {
            val target = File(gameDir, rel)
            val bak = File(target.parentFile, "${target.name}.vie.bak")
            if (bak.exists()) {
                bak.copyTo(target, overwrite = true)
                bak.delete()
                restoredFiles.add(rel)
            }
        }
        return MobileTuneReport(ok = true, preset = BoostPreset.BALANCED, filesTuned = restoredFiles, restored = true)
    }

    private fun backupOnce(file: File) {
        if (!file.exists()) return
        val bak = File(file.parentFile, "${file.name}.vie.bak")
        if (!bak.exists()) {
            file.copyTo(bak, overwrite = false)
        }
    }

    private fun writeConfig(root: File, rel: String, body: String, tuned: MutableList<String>) {
        val f = File(root, rel)
        f.parentFile?.mkdirs()
        backupOnce(f)
        f.writeText(body + "\n")
        tuned.add(rel)
    }

    private fun updateOptionsTxt(file: File, updates: Map<String, String>) {
        val existing = if (file.exists()) file.readLines().toMutableList() else mutableListOf()
        val seen = mutableSetOf<String>()
        val updated = existing.map { line ->
            val idx = line.indexOf(':')
            if (idx > 0) {
                val k = line.substring(0, idx)
                val v = updates[k]
                if (v != null) {
                    seen.add(k)
                    return@map "$k:$v"
                }
            }
            line
        }.toMutableList()
        for ((k, v) in updates) {
            if (k !in seen) updated.add("$k:$v")
        }
        file.writeText(updated.joinToString("\n") + "\n")
    }
}
