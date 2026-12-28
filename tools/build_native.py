#!/usr/bin/env python3
"""Cross-platform build helper for Vie Launcher C11 core + Rust engine."""

from __future__ import annotations

import argparse
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
C_SRC_DIR = ROOT / "native" / "vie_boost_core"
C_BUILD_DIR = C_SRC_DIR / "build"
RUST_DIR = ROOT / "native" / "vie_rust_engine"
DIST_DIR = ROOT / "native" / "dist"

MINGW_BIN = (
    Path.home()
    / "AppData/Local/Microsoft/WinGet/Packages/MartinStorsjo.LLVM-MinGW.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe/llvm-mingw-20260908-ucrt-x86_64/bin"
)
CARGO_BIN = Path.home() / ".cargo" / "bin"


def normalize_arch(raw: str) -> str:
    low = raw.strip().lower()
    if low in ("arm64", "aarch64"):
        return "arm64"
    if low in ("x64", "x86_64", "amd64"):
        return "x64"
    return low


def host_arch() -> str:
    return normalize_arch(platform.machine())


def find_tool(name: str, fallbacks: list[str] | None = None) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    for candidate in fallbacks or []:
        if Path(candidate).exists():
            return candidate
    return None


def reset_dir(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True, exist_ok=True)


def macos_cmake_arch(arch: str) -> str:
    return "x86_64" if arch == "x64" else "arm64"


def macos_rust_triple(arch: str) -> str:
    return "x86_64-apple-darwin" if arch == "x64" else "aarch64-apple-darwin"


def build_c11(target_arch: str, is_cross: bool) -> int:
    cmake = find_tool("cmake", [r"C:\Program Files\CMake\bin\cmake.exe"])
    if not cmake:
        print("[ERROR] CMake not found.")
        return 1

    ninja = find_tool(
        "ninja",
        [
            str(
                Path.home()
                / "AppData/Local/Microsoft/WinGet/Packages/Ninja-build.Ninja_Microsoft.Winget.Source_8wekyb3d8bbwe/ninja.EXE"
            )
        ],
    )
    if os.name == "nt":
        c_compiler = find_tool("clang", [str(MINGW_BIN / "clang.exe")])
    else:
        c_compiler = find_tool("clang") or find_tool("gcc") or find_tool("cc")

    arch_marker = C_BUILD_DIR / ".vie_target_arch"
    if C_BUILD_DIR.exists():
        prev_arch = arch_marker.read_text(encoding="utf-8").strip() if arch_marker.exists() else ""
        if prev_arch != target_arch:
            reset_dir(C_BUILD_DIR)
    else:
        C_BUILD_DIR.mkdir(parents=True, exist_ok=True)
    arch_marker.write_text(target_arch, encoding="utf-8")

    cfg_cmd = [cmake, "-S", str(C_SRC_DIR), "-B", str(C_BUILD_DIR), "-DCMAKE_BUILD_TYPE=Release"]
    if ninja:
        cfg_cmd += ["-G", "Ninja", f"-DCMAKE_MAKE_PROGRAM={ninja}"]
    if c_compiler:
        cfg_cmd += [f"-DCMAKE_C_COMPILER={c_compiler}"]
    if sys.platform == "darwin":
        cfg_cmd += [f"-DCMAKE_OSX_ARCHITECTURES={macos_cmake_arch(target_arch)}"]

    print(f"[C11] Configuring CMake (arch={target_arch}, cross={is_cross})...")
    res = subprocess.run(cfg_cmd)
    if res.returncode != 0:
        return res.returncode

    print("[C11] Building vie_boost_core...")
    res = subprocess.run([cmake, "--build", str(C_BUILD_DIR), "--config", "Release"])
    if res.returncode != 0:
        return res.returncode

    for name in [
        "vie_boost_cli.exe",
        "vie_boost_cli",
        "vie_boost_native.dll",
        "libvie_boost_native.dll",
        "libvie_boost_native.so",
        "libvie_boost_native.dylib",
    ]:
        for candidate in [C_BUILD_DIR / name, C_BUILD_DIR / "Release" / name]:
            if candidate.exists():
                target = DIST_DIR / name
                shutil.copy2(candidate, target)
                if os.name != "nt":
                    os.chmod(target, 0o755)
                print(f"[OK] {target} ({target.stat().st_size:,} bytes)")
                break

    if is_cross:
        print(f"[C11 TEST] Skipping test execution for cross-arch build ({target_arch} on {host_arch()}).")
        return 0

    for test_name in ["test_vie_boost.exe", "test_vie_boost"]:
        for candidate in [C_BUILD_DIR / test_name, C_BUILD_DIR / "Release" / test_name]:
            if candidate.exists():
                print(f"[C11 TEST] {candidate.name}")
                tres = subprocess.run([str(candidate)])
                if tres.returncode != 0:
                    return tres.returncode
                break
    return 0


def build_rust(target_arch: str, is_cross: bool) -> int:
    cargo = find_tool("cargo", [str(CARGO_BIN / "cargo.exe"), str(CARGO_BIN / "cargo")])
    if not cargo:
        print("[WARN] cargo not found — skipping vie_rust_engine.")
        return 0

    env = os.environ.copy()
    extra_paths = [str(CARGO_BIN)]
    if os.name == "nt" and MINGW_BIN.exists():
        extra_paths.append(str(MINGW_BIN))
    env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])

    rust_triple: str | None = None
    if sys.platform == "darwin":
        rust_triple = macos_rust_triple(target_arch)

    if not is_cross:
        print("[RUST] Running vie_rust_engine unit tests...")
        test_cmd = [cargo, "test"]
        if rust_triple:
            test_cmd += ["--target", rust_triple]
        tres = subprocess.run(test_cmd, cwd=str(RUST_DIR), env=env)
        if tres.returncode != 0:
            return tres.returncode
    else:
        print(f"[RUST TEST] Skipping test execution for cross-arch build ({target_arch} on {host_arch()}).")

    build_cmd = [cargo, "build", "--release"]
    if rust_triple:
        build_cmd += ["--target", rust_triple]
    print(f"[RUST] Building release ({' '.join(build_cmd)})...")
    bres = subprocess.run(build_cmd, cwd=str(RUST_DIR), env=env)
    if bres.returncode != 0:
        return bres.returncode

    exe_name = "vie_rust_engine.exe" if os.name == "nt" else "vie_rust_engine"
    if rust_triple:
        built = RUST_DIR / "target" / rust_triple / "release" / exe_name
    else:
        built = RUST_DIR / "target" / "release" / exe_name
    if not built.exists():
        print(f"[ERROR] Missing built Rust binary: {built}")
        return 1
    target = DIST_DIR / exe_name
    shutil.copy2(built, target)
    if os.name != "nt":
        os.chmod(target, 0o755)
    print(f"[OK] {target} ({target.stat().st_size:,} bytes)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Vie Launcher native C11 + Rust engines.")
    parser.add_argument("--arch", choices=("auto", "x64", "arm64"), default="auto")
    args = parser.parse_args()

    h_arch = host_arch()
    target_arch = h_arch if args.arch == "auto" else args.arch
    is_cross = target_arch != h_arch

    reset_dir(DIST_DIR)
    rc = build_c11(target_arch, is_cross)
    if rc != 0:
        return rc
    return build_rust(target_arch, is_cross)


if __name__ == "__main__":
    sys.exit(main())
