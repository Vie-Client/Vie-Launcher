#!/usr/bin/env python3
"""Cross-platform build helper for Vie Launcher C11 core + Rust engine."""

from __future__ import annotations

import os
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


def find_tool(name: str, fallbacks: list[str]) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    for candidate in fallbacks:
        if Path(candidate).exists():
            return candidate
    return None


def build_c11() -> int:
    cmake = find_tool("cmake", [r"C:\Program Files\CMake\bin\cmake.exe"])
    if not cmake:
        print("[LỖI] Không tìm thấy CMake.")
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
    c_compiler = find_tool("clang", [str(MINGW_BIN / "clang.exe")])

    C_BUILD_DIR.mkdir(parents=True, exist_ok=True)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    cfg_cmd = [cmake, "-S", str(C_SRC_DIR), "-B", str(C_BUILD_DIR), "-DCMAKE_BUILD_TYPE=Release"]
    if ninja:
        cfg_cmd += ["-G", "Ninja", f"-DCMAKE_MAKE_PROGRAM={ninja}"]
    if c_compiler:
        cfg_cmd += [f"-DCMAKE_C_COMPILER={c_compiler}"]

    print("[C11] Cấu hình CMake...")
    res = subprocess.run(cfg_cmd)
    if res.returncode != 0:
        return res.returncode

    print("[C11] Đang biên dịch vie_boost_core...")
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
                print(f"[OK] {target} ({target.stat().st_size:,} bytes)")
                break

    for test_name in ["test_vie_boost.exe", "test_vie_boost"]:
        for candidate in [C_BUILD_DIR / test_name, C_BUILD_DIR / "Release" / test_name]:
            if candidate.exists():
                print(f"[C11 TEST] {candidate.name}")
                tres = subprocess.run([str(candidate)])
                if tres.returncode != 0:
                    return tres.returncode
                break
    return 0


def build_rust() -> int:
    cargo = find_tool("cargo", [str(CARGO_BIN / "cargo.exe"), str(CARGO_BIN / "cargo")])
    if not cargo:
        print("[CẢNH BÁO] Chưa tìm thấy cargo — bỏ qua vie_rust_engine.")
        return 0

    env = os.environ.copy()
    extra_paths = [str(CARGO_BIN)]
    if MINGW_BIN.exists():
        extra_paths.append(str(MINGW_BIN))
    env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])

    print("[RUST] Đang chạy unit test vie_rust_engine...")
    tres = subprocess.run([cargo, "test"], cwd=str(RUST_DIR), env=env)
    if tres.returncode != 0:
        return tres.returncode

    print("[RUST] Đang biên dịch release (opt-level=3, LTO)...")
    bres = subprocess.run([cargo, "build", "--release"], cwd=str(RUST_DIR), env=env)
    if bres.returncode != 0:
        return bres.returncode

    exe_name = "vie_rust_engine.exe" if os.name == "nt" else "vie_rust_engine"
    built = RUST_DIR / "target" / "release" / exe_name
    if not built.exists():
        print(f"[LỖI] Không tìm thấy {built}")
        return 1
    target = DIST_DIR / exe_name
    shutil.copy2(built, target)
    print(f"[OK] {target} ({target.stat().st_size:,} bytes)")
    return 0


def main() -> int:
    rc = build_c11()
    if rc != 0:
        return rc
    return build_rust()


if __name__ == "__main__":
    sys.exit(main())
