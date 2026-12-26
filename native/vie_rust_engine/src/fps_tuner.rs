use serde::Serialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FpsTuneReport {
    pub ok: bool,
    pub preset: String,
    pub options_tuned: bool,
    pub sodium_tuned: bool,
    pub has_backup: bool,
    pub restored: bool,
    pub applied_keys: Vec<String>,
    pub configs_tuned: Vec<String>,
}

fn preset_pairs(preset: &str) -> Vec<(&'static str, &'static str)> {
    match preset {
        "balanced" => vec![
            ("enableVsync", "false"),
            ("maxFps", "180"),
            ("entityShadows", "false"),
            ("particles", "1"),
            ("graphicsMode", "1"),
            ("renderClouds", "\"fast\""),
            ("mipmapLevels", "4"),
            ("biomeBlendRadius", "2"),
            ("simulationDistance", "8"),
            ("prioritizeChunkUpdates", "1"),
        ],
        "low_end" => vec![
            ("enableVsync", "false"),
            ("maxFps", "144"),
            ("entityShadows", "false"),
            ("particles", "2"),
            ("graphicsMode", "0"),
            ("renderClouds", "\"false\""),
            ("renderDistance", "8"),
            ("simulationDistance", "5"),
            ("mipmapLevels", "0"),
            ("biomeBlendRadius", "0"),
            ("entityDistanceScaling", "0.5"),
            ("ao", "false"),
            ("viewBobbing", "false"),
            ("prioritizeChunkUpdates", "1"),
        ],
        "turbo" => vec![
            ("enableVsync", "false"),
            ("maxFps", "260"),
            ("entityShadows", "false"),
            ("particles", "2"),
            ("graphicsMode", "0"),
            ("renderClouds", "\"false\""),
            ("mipmapLevels", "0"),
            ("biomeBlendRadius", "0"),
            ("simulationDistance", "5"),
            ("entityDistanceScaling", "0.65"),
            ("ao", "false"),
            ("viewBobbing", "false"),
            ("prioritizeChunkUpdates", "1"),
        ],
        _ => vec![
            ("enableVsync", "false"),
            ("maxFps", "260"),
            ("entityShadows", "false"),
            ("particles", "1"),
            ("graphicsMode", "0"),
            ("renderClouds", "\"false\""),
            ("mipmapLevels", "2"),
            ("biomeBlendRadius", "1"),
            ("simulationDistance", "6"),
            ("entityDistanceScaling", "0.75"),
            ("ao", "true"),
            ("fullscreen", "false"),
            ("prioritizeChunkUpdates", "1"),
        ],
    }
}

pub fn apply_options_txt(existing: &str, pairs: &[(&str, &str)]) -> (String, Vec<String>) {
    let mut updates: BTreeMap<String, String> = BTreeMap::new();
    for &(k, v) in pairs {
        updates.insert(k.to_string(), v.to_string());
    }

    let mut lines: Vec<String> = Vec::new();
    let mut seen: BTreeMap<String, bool> = BTreeMap::new();
    let mut applied: Vec<String> = Vec::new();

    for line in existing.lines() {
        if let Some((key, _)) = line.split_once(':') {
            if let Some(new_val) = updates.get(key) {
                lines.push(format!("{}:{}", key, new_val));
                seen.insert(key.to_string(), true);
                applied.push(format!("{}:{}", key, new_val));
                continue;
            }
        }
        lines.push(line.to_string());
    }

    for &(k, v) in pairs {
        if !seen.contains_key(k) {
            lines.push(format!("{}:{}", k, v));
            applied.push(format!("{}:{}", k, v));
        }
    }

    let mut out = lines.join("\n");
    out.push('\n');
    (out, applied)
}

fn backup_file(target: &Path) {
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".vie.bak");
    let bak = target.with_file_name(name);
    if bak.exists() {
        return;
    }
    if target.exists() {
        let _ = fs::copy(target, &bak);
    } else {
        let _ = fs::write(&bak, "");
    }
}

fn restore_file(target: &Path) -> bool {
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".vie.bak");
    let bak = target.with_file_name(name);
    if !bak.exists() {
        return false;
    }
    let meta = fs::metadata(&bak).ok();
    let ok = if meta.map(|m| m.len()).unwrap_or(0) == 0 {
        let _ = fs::remove_file(target);
        true
    } else {
        fs::copy(&bak, target).is_ok()
    };
    if ok {
        let _ = fs::remove_file(&bak);
    }
    ok
}

fn tracked_files(game_dir: &Path) -> Vec<(&'static str, std::path::PathBuf)> {
    let cfg = game_dir.join("config");
    vec![
        ("options.txt", game_dir.join("options.txt")),
        ("sodium-options.json", cfg.join("sodium-options.json")),
        ("immediatelyfast.json", cfg.join("immediatelyfast.json")),
        ("entityculling.json", cfg.join("entityculling.json")),
        ("badoptimizations.txt", cfg.join("badoptimizations.txt")),
        ("moreculling.toml", cfg.join("moreculling.toml")),
    ]
}

fn has_backup_for(target: &Path) -> bool {
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".vie.bak");
    target.with_file_name(name).exists()
}

pub fn inspect_fps_tuning(game_dir: &Path) -> FpsTuneReport {
    let files = tracked_files(game_dir);
    let mut configs_tuned = Vec::new();
    for (label, path) in &files {
        if has_backup_for(path) {
            configs_tuned.push((*label).to_string());
        }
    }
    let options_tuned = has_backup_for(&files[0].1);
    let sodium_tuned = has_backup_for(&files[1].1);
    let has_backup = !configs_tuned.is_empty();
    FpsTuneReport {
        ok: true,
        preset: "inspect".to_string(),
        options_tuned,
        sodium_tuned,
        has_backup,
        restored: false,
        applied_keys: Vec::new(),
        configs_tuned,
    }
}

pub fn restore_fps_backups(game_dir: &Path) -> FpsTuneReport {
    let mut restored_any = false;
    for (_label, path) in tracked_files(game_dir) {
        if restore_file(&path) {
            restored_any = true;
        }
    }
    FpsTuneReport {
        ok: true,
        preset: "restored".to_string(),
        options_tuned: false,
        sodium_tuned: false,
        has_backup: false,
        restored: restored_any,
        applied_keys: Vec::new(),
        configs_tuned: Vec::new(),
    }
}

fn merge_toml_kv(existing: &str, pairs: &[(&str, &str)]) -> String {
    let mut updates: BTreeMap<&str, &str> = BTreeMap::new();
    for &(k, v) in pairs {
        updates.insert(k, v);
    }
    let mut lines = Vec::new();
    let mut seen = BTreeMap::new();
    for line in existing.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with('#') && !trimmed.starts_with('[') {
            if let Some((k, _)) = trimmed.split_once('=') {
                let key = k.trim();
                if let Some(&val) = updates.get(key) {
                    lines.push(format!("{} = {}", key, val));
                    seen.insert(key.to_string(), true);
                    continue;
                }
            }
        }
        lines.push(line.to_string());
    }
    for &(k, v) in pairs {
        if !seen.contains_key(k) {
            lines.push(format!("{} = {}", k, v));
        }
    }
    let mut out = lines.join("\n");
    out.push('\n');
    out
}

pub fn tune_game_dir_fps(game_dir: &Path, preset: &str) -> FpsTuneReport {
    let _ = fs::create_dir_all(game_dir);
    let cfg_dir = game_dir.join("config");
    let _ = fs::create_dir_all(&cfg_dir);
    let pairs = preset_pairs(preset);
    let mut configs_tuned = Vec::new();

    // 1. options.txt
    let opt_file = game_dir.join("options.txt");
    let existing_opt = fs::read_to_string(&opt_file).unwrap_or_default();
    backup_file(&opt_file);
    let (updated_txt, applied_keys) = apply_options_txt(&existing_opt, &pairs);
    let options_tuned = fs::write(&opt_file, updated_txt).is_ok();
    if options_tuned {
        configs_tuned.push("options.txt".to_string());
    }

    // 2. config/sodium-options.json
    let sod_file = cfg_dir.join("sodium-options.json");
    backup_file(&sod_file);
    let mut sod_val: Value = fs::read_to_string(&sod_file)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| json!({}));

    let cpus = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    let builder_threads = match preset {
        "low_end" => 0,
        "balanced" => (cpus / 2).max(1).min(4),
        "turbo" => (cpus / 2).max(2).min(8),
        _ => (cpus / 2).max(2).min(6),
    };
    let render_ahead = match preset {
        "turbo" | "competitive" => 1,
        _ => 2,
    };

    if let Some(root) = sod_val.as_object_mut() {
        let perf = root.entry("performance").or_insert_with(|| json!({}));
        if let Some(pobj) = perf.as_object_mut() {
            pobj.insert("chunk_builder_threads".to_string(), json!(builder_threads));
            pobj.insert("always_defer_chunk_updates".to_string(), json!(true));
            pobj.insert("use_block_face_culling".to_string(), json!(true));
            pobj.insert("use_fog_occlusion".to_string(), json!(true));
            pobj.insert("use_entity_culling".to_string(), json!(true));
            pobj.insert("use_particle_culling".to_string(), json!(true));
            pobj.insert("animate_only_visible_textures".to_string(), json!(true));
        }
        let adv = root.entry("advanced").or_insert_with(|| json!({}));
        if let Some(aobj) = adv.as_object_mut() {
            aobj.insert("use_no_error_g_l_context".to_string(), json!(true));
            aobj.insert("cpu_render_ahead_limit".to_string(), json!(render_ahead));
            aobj.insert("use_persistent_mapping".to_string(), json!(true));
        }
    }
    let sodium_tuned = serde_json::to_string_pretty(&sod_val)
        .ok()
        .map(|s| fs::write(&sod_file, s).is_ok())
        .unwrap_or(false);
    if sodium_tuned {
        configs_tuned.push("sodium-options.json".to_string());
    }

    // 3. config/immediatelyfast.json
    let if_file = cfg_dir.join("immediatelyfast.json");
    backup_file(&if_file);
    let mut if_val: Value = fs::read_to_string(&if_file)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| json!({}));
    if let Some(obj) = if_val.as_object_mut() {
        obj.insert("hud_batching".to_string(), json!(true));
        obj.insert("font_atlas_resizing".to_string(), json!(true));
        obj.insert("map_atlas_generation".to_string(), json!(true));
        obj.insert("experimental_screen_batching".to_string(), json!(true));
        obj.insert("dont_add_info_into_debug_hud".to_string(), json!(true));
    }
    if serde_json::to_string_pretty(&if_val)
        .ok()
        .map(|s| fs::write(&if_file, s).is_ok())
        .unwrap_or(false)
    {
        configs_tuned.push("immediatelyfast.json".to_string());
    }

    // 4. config/entityculling.json
    let ec_file = cfg_dir.join("entityculling.json");
    backup_file(&ec_file);
    let mut ec_val: Value = fs::read_to_string(&ec_file)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| json!({}));
    let tracing_dist = match preset {
        "turbo" | "low_end" => 64,
        "competitive" => 96,
        _ => 128,
    };
    if let Some(obj) = ec_val.as_object_mut() {
        obj.insert("tracingDistance".to_string(), json!(tracing_dist));
        obj.insert("sleepDelay".to_string(), json!(5));
        obj.insert("tickCulling".to_string(), json!(true));
        obj.insert("skipBlockEntityCulling".to_string(), json!(false));
    }
    if serde_json::to_string_pretty(&ec_val)
        .ok()
        .map(|s| fs::write(&ec_file, s).is_ok())
        .unwrap_or(false)
    {
        configs_tuned.push("entityculling.json".to_string());
    }

    // 5. config/badoptimizations.txt
    let bo_file = cfg_dir.join("badoptimizations.txt");
    backup_file(&bo_file);
    let existing_bo = fs::read_to_string(&bo_file).unwrap_or_default();
    let bo_pairs = [
        ("enable_lightmap_caching", "true"),
        ("enable_sky_color_caching", "true"),
        ("enable_entity_renderer_caching", "true"),
        ("enable_block_entity_renderer_caching", "true"),
        ("enable_particle_manager_optimization", "true"),
        ("enable_remove_redundant_fov_calculations", "true"),
        ("enable_sky_angle_caching_in_worldrenderer", "true"),
        ("enable_entity_flag_caching", "true"),
    ];
    let (updated_bo, _) = apply_options_txt(&existing_bo, &bo_pairs);
    if fs::write(&bo_file, updated_bo).is_ok() {
        configs_tuned.push("badoptimizations.txt".to_string());
    }

    // 6. config/moreculling.toml
    let mc_file = cfg_dir.join("moreculling.toml");
    backup_file(&mc_file);
    let existing_mc = fs::read_to_string(&mc_file).unwrap_or_default();
    let mc_pairs = [
        ("enableSodiumMenu", "true"),
        ("cloudCulling", "true"),
        ("signTextCulling", "true"),
        ("rainCulling", "true"),
        ("beaconBeamCulling", "true"),
        ("leavesCullingMode", "\"check_surrounding\""),
        ("itemFrameMapCulling", "true"),
    ];
    let updated_mc = merge_toml_kv(&existing_mc, &mc_pairs);
    if fs::write(&mc_file, updated_mc).is_ok() {
        configs_tuned.push("moreculling.toml".to_string());
    }

    FpsTuneReport {
        ok: options_tuned || sodium_tuned,
        preset: preset.to_string(),
        options_tuned,
        sodium_tuned,
        has_backup: true,
        restored: false,
        applied_keys,
        configs_tuned,
    }
}
