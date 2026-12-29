#!/usr/bin/env python3
"""
Reproducible overlay assembler for Vie Launcher Mobile (Android).

Fetches pinned Zalith Launcher 2 (GPL-3.0) at a verified commit, applies Vie Launcher
branding, applicationId, icons, C11 libvie_boost_jni.so, Discord OAuth2 + Vie Client
installer overlay, and native-safe R8 rules, then optionally builds the signed APK.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ZALITH_REPO = "https://github.com/ZalithLauncher/ZalithLauncher2.git"
ZALITH_COMMIT = "38c3e644389bd7f6659ec62c0234910e9d63f768"
OAUTH_CLIENT_ID_DEFAULT = "c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb"
APP_ID = "com.vieclient.launcher"
VERSION_CODE = "10100"
VERSION_NAME = "1.1.0"

SCRIPT_DIR = Path(__file__).resolve().parent
ANDROID_APP_DIR = SCRIPT_DIR.parent
REPO_ROOT = ANDROID_APP_DIR.parent
OVERLAY_JAVA_DIR = ANDROID_APP_DIR / "vie-overlay" / "java" / "com" / "vieclient" / "launcher"
WORK_DIR = ANDROID_APP_DIR / ".upstream-zalith2"
BUILD_OUT_DIR = ANDROID_APP_DIR / "build-out"
ICON_SRC = ANDROID_APP_DIR / "app" / "src" / "main" / "res" / "drawable" / "vie_logo.png"
BOOST_CORE_DIR = REPO_ROOT / "native" / "vie_boost_core"
BOOST_JNI_C = REPO_ROOT / "platforms" / "android" / "jni" / "vie_boost_jni.c"


def run(cmd: list[str], cwd: Path | None = None, env: dict[str, str] | None = None) -> None:
    print(f"[cmd] {' '.join(cmd)}")
    subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=env, check=True)


def replace_required(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise RuntimeError(f"Patch anchor not found ({label}): {old!r}")
    return text.replace(old, new, 1)


def replace_regex_required(text: str, pattern: str, repl: str, label: str) -> str:
    updated, count = re.subn(pattern, repl, text, count=1, flags=re.MULTILINE)
    if count == 0:
        raise RuntimeError(f"Regex patch anchor not found ({label}): {pattern!r}")
    return updated


def fetch_upstream() -> None:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    if not (WORK_DIR / ".git").exists():
        run(["git", "init"], cwd=WORK_DIR)
        run(["git", "remote", "add", "origin", ZALITH_REPO], cwd=WORK_DIR)
        run(["git", "fetch", "--depth", "1", "origin", ZALITH_COMMIT], cwd=WORK_DIR)
        run(["git", "checkout", "--force", "FETCH_HEAD"], cwd=WORK_DIR)
    else:
        run(["git", "reset", "--hard", "HEAD"], cwd=WORK_DIR)
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=str(WORK_DIR), text=True).strip()
        if head != ZALITH_COMMIT:
            run(["git", "fetch", "--depth", "1", "origin", ZALITH_COMMIT], cwd=WORK_DIR)
            run(["git", "checkout", "--force", "FETCH_HEAD"], cwd=WORK_DIR)
        run(["git", "clean", "-fd"], cwd=WORK_DIR)
    print(f"[ok] Upstream ZalithLauncher2 pinned at {ZALITH_COMMIT}")


def ensure_keystore(app_dir: Path) -> Path:
    jks = app_dir / "vie_launcher_release.jks"
    if jks.exists():
        return jks
    store_pass = os.environ.get("STORE_PASSWORD", "").strip() or "vieclient"
    key_pass = os.environ.get("KEY_PASSWORD", "").strip() or store_pass
    keytool = shutil.which("keytool")
    if not keytool:
        java_home = os.environ.get("JAVA_HOME", "")
        candidate = Path(java_home) / "bin" / ("keytool.exe" if os.name == "nt" else "keytool")
        if candidate.exists():
            keytool = str(candidate)
    if not keytool:
        print("[warn] keytool not found; skipping keystore generation (dry-run mode).")
        return jks
    run([
        keytool,
        "-genkeypair",
        "-v",
        "-keystore", str(jks),
        "-alias", "vie",
        "-keyalg", "RSA",
        "-keysize", "2048",
        "-validity", "10000",
        "-storepass", store_pass,
        "-keypass", key_pass,
        "-dname", "CN=Vie Launcher, O=Vie Client, C=VN",
    ])
    return jks


def patch_gradle_properties(app_dir: Path) -> None:
    path = app_dir / "gradle.properties"
    text = path.read_text(encoding="utf-8")
    text = replace_regex_required(text, r"^launcher_name=.*$", "launcher_name=VieLauncher", "launcher_name")
    text = replace_regex_required(text, r"^launcher_app_name=.*$", "launcher_app_name=Vie Launcher", "launcher_app_name")
    text = replace_regex_required(text, r"^launcher_short_name=.*$", "launcher_short_name=VIE", "launcher_short_name")
    text = replace_regex_required(
        text, r"^url_home=.*$", "url_home=https://github.com/Vie-Client/Vie-Launcher", "url_home"
    )
    text = replace_regex_required(text, r"^launcher_version_code=.*$", f"launcher_version_code={VERSION_CODE}", "version_code")
    text = replace_regex_required(text, r"^launcher_version_name=.*$", f"launcher_version_name={VERSION_NAME}", "version_name")
    oauth_id = os.environ.get("OAUTH_CLIENT_ID", "").strip() or OAUTH_CLIENT_ID_DEFAULT
    if re.search(r"^#?oauth_client_id=.*$", text, flags=re.MULTILINE):
        text = re.sub(r"^#?oauth_client_id=.*$", f"oauth_client_id={oauth_id}", text, count=1, flags=re.MULTILINE)
    else:
        text += f"\noauth_client_id={oauth_id}\n"
    text = re.sub(r"^legal_docs_ref=.*$", "#legal_docs_ref=", text, flags=re.MULTILINE)
    path.write_text(text, encoding="utf-8")
    print("[ok] Patched ZalithLauncher/gradle.properties")


def patch_app_build_gradle(app_dir: Path) -> None:
    path = app_dir / "build.gradle.kts"
    text = path.read_text(encoding="utf-8")

    # Replace applicationId & remove .v2 suffix while keeping namespace intact
    text = replace_required(
        text,
        '        applicationId = zalithPackageName\n        applicationIdSuffix = ".v2"',
        f'        applicationId = "{APP_ID}"',
        "applicationId",
    )

    # Fix getKeyFromLocal so empty env strings (unset GitHub Secrets) fall back to defaults
    text = replace_required(
        text,
        '    val key = System.getenv(envKey)',
        '    val key = System.getenv(envKey)?.takeIf { it.isNotBlank() }',
        "getKeyFromLocal blank env guard",
    )

    # Configure release signing keystore with safe CI defaults
    old_release_sign = '''        create("releaseBuild") {
            storeFile = file("zalith_launcher.jks")
            storePassword = getKeyFromLocal("STORE_PASSWORD", ".store_password.txt")
            keyAlias = "movtery_zalith"
            keyPassword = getKeyFromLocal("KEY_PASSWORD", ".key_password.txt")
        }'''
    new_release_sign = '''        create("releaseBuild") {
            storeFile = file("vie_launcher_release.jks")
            storePassword = getKeyFromLocal("STORE_PASSWORD", ".store_password.txt", "vieclient")
            keyAlias = "vie"
            keyPassword = getKeyFromLocal("KEY_PASSWORD", ".key_password.txt", "vieclient")
        }'''
    text = replace_required(text, old_release_sign, new_release_sign, "releaseBuild signingConfig")
    path.write_text(text, encoding="utf-8")
    print("[ok] Patched ZalithLauncher/build.gradle.kts")


def patch_manifest(app_dir: Path) -> None:
    path = app_dir / "src" / "main" / "AndroidManifest.xml"
    text = path.read_text(encoding="utf-8")
    text = replace_required(
        text,
        'android:authorities="${packageName}.document.provider"',
        'android:authorities="${applicationId}.document.provider"',
        "FolderProvider authority",
    )
    text = replace_required(
        text,
        'android:authorities="${packageName}.provider"',
        'android:authorities="${applicationId}.provider"',
        "FileProvider authority",
    )
    path.write_text(text, encoding="utf-8")
    print("[ok] Patched AndroidManifest.xml")


def patch_icons(app_dir: Path) -> None:
    res_dir = app_dir / "src" / "main" / "res"
    drawable_dir = res_dir / "drawable"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    if not ICON_SRC.is_file():
        raise RuntimeError(f"Missing Vie logo icon at {ICON_SRC}")
    shutil.copy2(ICON_SRC, drawable_dir / "vie_logo.png")

    # Adaptive icon on dark obsidian background so dragon mark renders cleanly on Android 8+
    bg_xml = res_dir / "values" / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#0A0A0D</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )
    adaptive = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background" />\n'
        '    <foreground android:drawable="@drawable/vie_logo" />\n'
        '</adaptive-icon>\n'
    )
    anydpi = res_dir / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    (anydpi / "ic_launcher.xml").write_text(adaptive, encoding="utf-8")
    (anydpi / "ic_launcher_round.xml").write_text(adaptive, encoding="utf-8")
    print("[ok] Updated app icons with vie_logo.png")


def patch_jni_boost(app_dir: Path) -> None:
    jni_dir = app_dir / "src" / "main" / "jni"
    dst = jni_dir / "vie_boost"
    if dst.exists():
        shutil.rmtree(dst)
    (dst / "include").mkdir(parents=True, exist_ok=True)
    (dst / "src").mkdir(parents=True, exist_ok=True)

    for hdr in (BOOST_CORE_DIR / "include").glob("*.h"):
        shutil.copy2(hdr, dst / "include" / hdr.name)
    for src in ("hw_probe.c", "process_boost.c", "fast_sha1.c"):
        shutil.copy2(BOOST_CORE_DIR / "src" / src, dst / "src" / src)
    shutil.copy2(BOOST_JNI_C, dst / "vie_boost_jni.c")

    android_mk = jni_dir / "Android.mk"
    mk_text = android_mk.read_text(encoding="utf-8")
    if "LOCAL_MODULE := vie_boost_jni" not in mk_text:
        mk_text += """

include $(CLEAR_VARS)
LOCAL_MODULE := vie_boost_jni
LOCAL_CFLAGS += -std=c11 -O3 -fvisibility=hidden -DVIE_STATIC
LOCAL_C_INCLUDES := $(LOCAL_PATH)/vie_boost/include
LOCAL_LDLIBS := -llog -lm
LOCAL_SRC_FILES := \\
    vie_boost/src/hw_probe.c \\
    vie_boost/src/process_boost.c \\
    vie_boost/src/fast_sha1.c \\
    vie_boost/vie_boost_jni.c
include $(BUILD_SHARED_LIBRARY)
"""
        android_mk.write_text(mk_text, encoding="utf-8")
    print("[ok] Wired libvie_boost_jni.so into jni/Android.mk")


def patch_proguard(app_dir: Path) -> None:
    path = app_dir / "proguard-rules.pro"
    text = path.read_text(encoding="utf-8")
    rules = """
# Vie Launcher Mobile Overlay
-keep class com.vieclient.launcher.nativebridge.VieBoostNative { *; }
-keep class com.vieclient.launcher.nativebridge.AndroidHardwareInfo { *; }
-keep class com.vieclient.launcher.nativebridge.AndroidTelemetry { *; }
-keep class com.vieclient.launcher.data.** { *; }
"""
    if "com.vieclient.launcher.nativebridge.VieBoostNative" not in text:
        path.write_text(text + rules, encoding="utf-8")
    print("[ok] Appended R8 keep rules to proguard-rules.pro")


def patch_strings(app_dir: Path) -> None:
    for rel in ("res/values/strings.xml", "res/values-vi/strings.xml"):
        p = app_dir / "src" / "main" / rel
        if not p.is_file():
            continue
        text = p.read_text(encoding="utf-8")
        if 'name="page_title_vie_client"' not in text:
            text = replace_required(
                text,
                "</resources>",
                '    <string name="page_title_vie_client">Vie Client</string>\n</resources>',
                f"page_title_vie_client in {rel}",
            )
            p.write_text(text, encoding="utf-8")
    print("[ok] Added page_title_vie_client string resource")


def copy_overlay_java(app_dir: Path) -> None:
    dst = app_dir / "src" / "main" / "java" / "com" / "vieclient" / "launcher"
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(OVERLAY_JAVA_DIR, dst)
    print(f"[ok] Copied Vie Kotlin overlay -> {dst}")


def patch_navigation_and_theme(app_dir: Path) -> None:
    java_root = app_dir / "src" / "main" / "java" / "com" / "movtery" / "zalithlauncher"

    # 1. NormalNavKey.kt
    nav_key_path = java_root / "ui" / "screens" / "NormalNavKey.kt"
    nav_text = nav_key_path.read_text(encoding="utf-8")
    nav_text = replace_required(
        nav_text,
        "    /** 启动器主页屏幕 */\n    @Serializable data object LauncherMain : NormalNavKey",
        (
            "    /** 启动器主页屏幕 */\n"
            "    @Serializable data object LauncherMain : NormalNavKey\n"
            "    @Serializable data object VieClient : NormalNavKey {\n"
            "        @Contextual override val title: AndroidStringText = androidText(R.string.page_title_vie_client)\n"
            "    }"
        ),
        "NormalNavKey.VieClient",
    )
    nav_key_path.write_text(nav_text, encoding="utf-8")

    # 2. ScreenBackStackViewModel.kt
    bs_path = java_root / "viewmodel" / "ScreenBackStackViewModel.kt"
    bs_text = bs_path.read_text(encoding="utf-8")
    bs_text = replace_required(
        bs_text,
        "        NormalNavKey.Multiplayer::class",
        "        NormalNavKey.Multiplayer::class,\n        NormalNavKey.VieClient::class",
        "clearBeforeNavKeys.VieClient",
    )
    bs_path.write_text(bs_text, encoding="utf-8")

    # 3. MainScreen.kt
    ms_path = java_root / "ui" / "screens" / "main" / "MainScreen.kt"
    ms_text = ms_path.read_text(encoding="utf-8")
    ms_text = replace_required(
        ms_text,
        "import com.movtery.zalithlauncher.viewmodel.sendToast",
        "import com.movtery.zalithlauncher.viewmodel.sendToast\nimport com.vieclient.launcher.ui.VieClientOverlayScreen",
        "MainScreen VieClientOverlayScreen import",
    )
    ms_text = replace_required(
        ms_text,
        "                toMultiplayerScreen = {\n"
        "                    screenBackStackModel.mainScreen.removeAndNavigateTo(\n"
        "                        removes = screenBackStackModel.clearBeforeNavKeys,\n"
        "                        screenKey = NormalNavKey.Multiplayer\n"
        "                    )\n"
        "                },",
        "                toVieClientScreen = {\n"
        "                    screenBackStackModel.mainScreen.removeAndNavigateTo(\n"
        "                        removes = screenBackStackModel.clearBeforeNavKeys,\n"
        "                        screenKey = NormalNavKey.VieClient\n"
        "                    )\n"
        "                },\n"
        "                toMultiplayerScreen = {\n"
        "                    screenBackStackModel.mainScreen.removeAndNavigateTo(\n"
        "                        removes = screenBackStackModel.clearBeforeNavKeys,\n"
        "                        screenKey = NormalNavKey.Multiplayer\n"
        "                    )\n"
        "                },",
        "MainScreen TopBar toVieClientScreen arg",
    )
    ms_text = replace_required(
        ms_text,
        "    toDownloadScreen: () -> Unit,\n    toMultiplayerScreen: () -> Unit,",
        "    toDownloadScreen: () -> Unit,\n    toVieClientScreen: () -> Unit,\n    toMultiplayerScreen: () -> Unit,",
        "TopBar param toVieClientScreen",
    )
    ms_text = replace_required(
        ms_text,
        "    val inMultiplayerScreen = mainScreenKey is NormalNavKey.Multiplayer",
        "    val inVieClientScreen = mainScreenKey is NormalNavKey.VieClient\n    val inMultiplayerScreen = mainScreenKey is NormalNavKey.Multiplayer",
        "TopBar inVieClientScreen flag",
    )
    ms_text = replace_required(
        ms_text,
        "                TopBarRailItem(\n"
        "                    selected = inMultiplayerScreen,\n"
        "                    painter = painterResource(R.drawable.ic_group_filled),\n"
        "                    text = stringResource(R.string.terracotta),\n"
        "                    onClick = {\n"
        "                        if (!inMultiplayerScreen) toMultiplayerScreen()\n"
        "                    },\n"
        "                )",
        "                TopBarRailItem(\n"
        "                    selected = inVieClientScreen,\n"
        "                    painter = painterResource(R.drawable.ic_star_filled),\n"
        "                    text = \"Vie Client\",\n"
        "                    onClick = {\n"
        "                        if (!inVieClientScreen) toVieClientScreen()\n"
        "                    },\n"
        "                )\n\n"
        "                TopBarRailItem(\n"
        "                    selected = inMultiplayerScreen,\n"
        "                    painter = painterResource(R.drawable.ic_group_filled),\n"
        "                    text = stringResource(R.string.terracotta),\n"
        "                    onClick = {\n"
        "                        if (!inMultiplayerScreen) toMultiplayerScreen()\n"
        "                    },\n"
        "                )",
        "TopBarRailItem VieClient",
    )
    ms_text = replace_required(
        ms_text,
        "                entry<NormalNavKey.License> { key ->",
        "                entry<NormalNavKey.VieClient> {\n"
        "                    VieClientOverlayScreen(\n"
        "                        onNavigateToDownload = {\n"
        "                            screenBackStackModel.navigateToDownload()\n"
        "                        },\n"
        "                        onShowToast = { msg ->\n"
        "                            eventViewModel.sendToast(androidText(msg))\n"
        "                        }\n"
        "                    )\n"
        "                }\n"
        "                entry<NormalNavKey.License> { key ->",
        "NavigationUI entry VieClient",
    )
    ms_path.write_text(ms_text, encoding="utf-8")

    # 4. LauncherSettings.kt default theme -> EMBERMIRE (crimson/ember vibe)
    ls_path = java_root / "setting" / "LauncherSettings.kt"
    ls_text = ls_path.read_text(encoding="utf-8")
    ls_text = replace_required(
        ls_text,
        "        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) ColorThemeType.DYNAMIC\n"
        "        else ColorThemeType.EMBERMIRE",
        "        ColorThemeType.EMBERMIRE",
        "LauncherSettings default theme",
    )
    ls_path.write_text(ls_text, encoding="utf-8")
    print("[ok] Patched NormalNavKey, ScreenBackStackViewModel, MainScreen, LauncherSettings")


def build_apk(arch: str, variant: str) -> Path:
    gradlew = WORK_DIR / ("gradlew.bat" if os.name == "nt" else "gradlew")
    if os.name != "nt":
        os.chmod(gradlew, 0o755)
    task = f"ZalithLauncher:assemble{variant}"
    build_env = os.environ.copy()
    if not build_env.get("STORE_PASSWORD", "").strip():
        build_env["STORE_PASSWORD"] = "vieclient"
    if not build_env.get("KEY_PASSWORD", "").strip():
        build_env["KEY_PASSWORD"] = build_env["STORE_PASSWORD"]
    run([str(gradlew), task, f"-Darch={arch}", "--no-daemon"], cwd=WORK_DIR, env=build_env)

    apk_dir = WORK_DIR / "ZalithLauncher" / "build" / "outputs" / "apk" / variant.lower()
    apks = sorted(apk_dir.glob("*.apk"))
    if not apks:
        raise RuntimeError(f"No APK produced under {apk_dir}")
    BUILD_OUT_DIR.mkdir(parents=True, exist_ok=True)
    abi_label = "arm64" if arch == "arm64" else arch
    out_apk = BUILD_OUT_DIR / f"Vie-Launcher-{VERSION_NAME}-android-{abi_label}.apk"
    shutil.copy2(apks[0], out_apk)
    print(f"[ok] Output APK: {out_apk} ({out_apk.stat().st_size / (1024 * 1024):.2f} MB)")
    return out_apk


def main() -> None:
    parser = argparse.ArgumentParser(description="Assemble Vie Launcher Mobile on top of Zalith Launcher 2")
    parser.add_argument("--skip-fetch", action="store_true", help="Skip fetching/resetting upstream repo")
    parser.add_argument("--build-release", action="store_true", help="Build release APK after patching")
    parser.add_argument("--build-debug", action="store_true", help="Build debug APK after patching")
    parser.add_argument("--arch", default="arm64", choices=["arm64", "arm", "x86_64", "x86", "all"])
    args = parser.parse_args()

    if not args.skip_fetch:
        fetch_upstream()

    app_dir = WORK_DIR / "ZalithLauncher"
    if not app_dir.is_dir():
        raise RuntimeError(f"Upstream ZalithLauncher directory not found: {app_dir}")

    patch_gradle_properties(app_dir)
    patch_app_build_gradle(app_dir)
    patch_manifest(app_dir)
    patch_icons(app_dir)
    patch_jni_boost(app_dir)
    patch_proguard(app_dir)
    patch_strings(app_dir)
    copy_overlay_java(app_dir)
    patch_navigation_and_theme(app_dir)
    ensure_keystore(app_dir)

    if args.build_release:
        build_apk(args.arch, "Release")
    elif args.build_debug:
        build_apk(args.arch, "Debug")
    else:
        print("[ok] Overlay assembly dry-run complete (no Gradle build requested).")


if __name__ == "__main__":
    main()
