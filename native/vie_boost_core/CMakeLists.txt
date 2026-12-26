cmake_minimum_required(VERSION 3.16)
project(vie_boost_core LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)

set(CORE_SOURCES
    src/hw_probe.c
    src/process_boost.c
    src/fast_sha1.c
)

# Shared library for FFI / future Android JNI
add_library(vie_boost_native SHARED ${CORE_SOURCES})
target_include_directories(vie_boost_native PUBLIC include)
target_compile_definitions(vie_boost_native PRIVATE VIE_BOOST_EXPORTS)

# Standalone CLI executable used by Electron main process
add_executable(vie_boost_cli ${CORE_SOURCES} src/cli_main.c)
target_include_directories(vie_boost_cli PRIVATE include)
target_compile_definitions(vie_boost_cli PRIVATE VIE_STATIC)

# Unit test binary
add_executable(test_vie_boost ${CORE_SOURCES} tests/test_vie_boost.c)
target_include_directories(test_vie_boost PRIVATE include)
target_compile_definitions(test_vie_boost PRIVATE VIE_STATIC)

if(WIN32)
    set(WIN_LIBS winmm psapi advapi32 user32)
    target_link_libraries(vie_boost_native PRIVATE ${WIN_LIBS})
    target_link_libraries(vie_boost_cli PRIVATE ${WIN_LIBS})
    target_link_libraries(test_vie_boost PRIVATE ${WIN_LIBS})
    target_compile_definitions(vie_boost_native PRIVATE WIN32_LEAN_AND_MEAN _WIN32_WINNT=0x0602)
    target_compile_definitions(vie_boost_cli PRIVATE WIN32_LEAN_AND_MEAN _WIN32_WINNT=0x0602)
    target_compile_definitions(test_vie_boost PRIVATE WIN32_LEAN_AND_MEAN _WIN32_WINNT=0x0602)

    if(MINGW OR CMAKE_C_COMPILER_ID MATCHES "Clang|GNU")
        target_link_options(vie_boost_native PRIVATE -static-libgcc)
        target_link_options(vie_boost_cli PRIVATE -static-libgcc -static)
        target_link_options(test_vie_boost PRIVATE -static-libgcc -static)
    endif()

    set_target_properties(vie_boost_native PROPERTIES PREFIX "")
elseif(ANDROID)
    target_link_libraries(vie_boost_native PRIVATE log m)
    target_link_options(vie_boost_native PRIVATE -Wl,-z,max-page-size=16384)
    target_compile_options(vie_boost_native PRIVATE -fvisibility=hidden)
elseif(UNIX)
    find_package(Threads REQUIRED)
    target_link_libraries(vie_boost_native PRIVATE Threads::Threads m)
    target_link_libraries(vie_boost_cli PRIVATE Threads::Threads m)
    target_link_libraries(test_vie_boost PRIVATE Threads::Threads m)
endif()

if(CMAKE_C_COMPILER_ID MATCHES "Clang|GNU")
    foreach(t vie_boost_native vie_boost_cli test_vie_boost)
        target_compile_options(${t} PRIVATE -O2 -Wall -Wextra -Wno-unused-parameter)
    endforeach()
endif()
