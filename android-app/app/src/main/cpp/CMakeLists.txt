cmake_minimum_required(VERSION 3.22.1)
project(vie_boost_jni LANGUAGES C)

set(CORE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../../native/vie_boost_core")
set(JNI_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../../platforms/android/jni")

add_library(vie_boost_jni SHARED
    "${CORE_DIR}/src/hw_probe.c"
    "${CORE_DIR}/src/process_boost.c"
    "${CORE_DIR}/src/fast_sha1.c"
    "${JNI_DIR}/vie_boost_jni.c"
)

target_include_directories(vie_boost_jni PRIVATE "${CORE_DIR}/include")
target_compile_definitions(vie_boost_jni PRIVATE VIE_STATIC)
target_compile_options(vie_boost_jni PRIVATE -std=c11 -O3 -fvisibility=hidden -Wall -Wextra)
target_link_options(vie_boost_jni PRIVATE "-Wl,-z,max-page-size=16384")
target_link_libraries(vie_boost_jni log m)
