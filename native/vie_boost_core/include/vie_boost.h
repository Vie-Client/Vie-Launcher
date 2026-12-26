#ifndef VIE_BOOST_H
#define VIE_BOOST_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#if defined(VIE_STATIC)
  #define VIE_API
#elif defined(_WIN32)
  #if defined(VIE_BOOST_EXPORTS)
    #define VIE_API __declspec(dllexport)
  #else
    #define VIE_API __declspec(dllimport)
  #endif
#else
  #define VIE_API __attribute__((visibility("default")))
#endif

typedef struct VieHardwareInfo {
    int32_t logical_cores;
    int32_t physical_cores;
    int32_t p_core_count;
    int32_t e_core_count;
    uint64_t p_core_mask;
    uint64_t total_ram_mb;
    uint64_t avail_ram_mb;
    char gpu_name[128];
    char os_name[64];
    char arch[32];
    int32_t is_hybrid_cpu;
} VieHardwareInfo;

typedef struct VieTelemetry {
    double cpu_load_pct;
    uint64_t total_ram_mb;
    uint64_t avail_ram_mb;
    uint64_t used_ram_mb;
    uint32_t game_pid;
    uint64_t game_ram_mb;
    uint32_t timer_res_us;
} VieTelemetry;

VIE_API int vie_probe_hardware(VieHardwareInfo* out_info);
VIE_API int vie_sample_telemetry(uint32_t game_pid, VieTelemetry* out_info);
VIE_API int vie_set_gpu_high_perf(const char* exe_path);
VIE_API int vie_set_disable_fso(const char* exe_path);
VIE_API int vie_trim_process_memory(uint32_t pid);
VIE_API int vie_optimize_game_process(
    uint32_t game_pid,
    int high_priority,
    int pin_pcores,
    int timer_1ms,
    int power_high,
    const char* trim_pids_csv,
    int wait_until_exit
);
VIE_API int vie_sha1_bytes(const uint8_t* data, uint64_t len, char out_hex[41]);
VIE_API int vie_sha1_file(const char* path, char out_hex[41]);
VIE_API int vie_verify_sha1_batch(
    const char* manifest_tsv_path,
    int thread_count,
    int* out_total,
    int* out_ok,
    int* out_failed,
    char** out_mismatches_json
);

#ifdef __cplusplus
}
#endif

#endif /* VIE_BOOST_H */
