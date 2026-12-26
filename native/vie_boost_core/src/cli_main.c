#include "vie_boost.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void print_json_escaped_str(const char* s) {
    putchar('"');
    for (const char* p = s; p && *p; ++p) {
        unsigned char c = (unsigned char)*p;
        if (c == '"') fputs("\\\"", stdout);
        else if (c == '\\') fputs("\\\\", stdout);
        else if (c == '\n') fputs("\\n", stdout);
        else if (c == '\r') fputs("\\r", stdout);
        else if (c == '\t') fputs("\\t", stdout);
        else if (c < 0x20) printf("\\u%04x", c);
        else putchar(c);
    }
    putchar('"');
}

int main(int argc, char** argv) {
    if (argc < 2) {
        fputs("{\"ok\":false,\"error\":\"missing_command\"}\n", stdout);
        return 1;
    }

    if (strcmp(argv[1], "--probe") == 0) {
        VieHardwareInfo hw;
        if (vie_probe_hardware(&hw) != 0) {
            fputs("{\"ok\":false,\"error\":\"probe_failed\"}\n", stdout);
            return 2;
        }
        printf("{\"ok\":true,\"logicalCores\":%d,\"physicalCores\":%d,\"pCoreCount\":%d,\"eCoreCount\":%d,"
               "\"pCoreMask\":\"%llu\",\"totalRamMb\":%llu,\"availRamMb\":%llu,\"isHybridCpu\":%s,"
               "\"gpuName\":",
               hw.logical_cores, hw.physical_cores, hw.p_core_count, hw.e_core_count,
               (unsigned long long)hw.p_core_mask,
               (unsigned long long)hw.total_ram_mb,
               (unsigned long long)hw.avail_ram_mb,
               hw.is_hybrid_cpu ? "true" : "false");
        print_json_escaped_str(hw.gpu_name);
        fputs(",\"osName\":", stdout);
        print_json_escaped_str(hw.os_name);
        fputs(",\"arch\":", stdout);
        print_json_escaped_str(hw.arch);
        fputs("}\n", stdout);
        return 0;
    }

    if (strcmp(argv[1], "--telemetry") == 0) {
        uint32_t game_pid = (argc >= 3) ? (uint32_t)strtoul(argv[2], NULL, 10) : 0;
        VieTelemetry tel;
        if (vie_sample_telemetry(game_pid, &tel) != 0) {
            fputs("{\"ok\":false,\"error\":\"telemetry_failed\"}\n", stdout);
            return 2;
        }
        printf("{\"ok\":true,\"cpuLoadPct\":%.2f,\"totalRamMb\":%llu,\"availRamMb\":%llu,\"usedRamMb\":%llu,"
               "\"gamePid\":%u,\"gameRamMb\":%llu,\"timerResUs\":%u}\n",
               tel.cpu_load_pct,
               (unsigned long long)tel.total_ram_mb,
               (unsigned long long)tel.avail_ram_mb,
               (unsigned long long)tel.used_ram_mb,
               tel.game_pid,
               (unsigned long long)tel.game_ram_mb,
               tel.timer_res_us);
        return 0;
    }

    if (strcmp(argv[1], "--gpu-pref") == 0 && argc >= 3) {
        int rc = vie_set_gpu_high_perf(argv[2]);
        printf("{\"ok\":%s,\"code\":%d}\n", rc == 0 ? "true" : "false", rc);
        return rc == 0 ? 0 : 2;
    }

    if (strcmp(argv[1], "--disable-fso") == 0 && argc >= 3) {
        int rc = vie_set_disable_fso(argv[2]);
        printf("{\"ok\":%s,\"code\":%d}\n", rc == 0 ? "true" : "false", rc);
        return rc == 0 ? 0 : 2;
    }

    if (strcmp(argv[1], "--trim-pid") == 0 && argc >= 3) {
        uint32_t pid = (uint32_t)strtoul(argv[2], NULL, 10);
        int rc = vie_trim_process_memory(pid);
        printf("{\"ok\":%s,\"code\":%d}\n", rc == 0 ? "true" : "false", rc);
        return rc == 0 ? 0 : 2;
    }

    if (strcmp(argv[1], "--trim-pids") == 0 && argc >= 3) {
        const char* p = argv[2];
        int ok_cnt = 0;
        while (*p) {
            while (*p == ',' || *p == ' ') p++;
            if (*p == '\0') break;
            char* end = NULL;
            unsigned long pid = strtoul(p, &end, 10);
            if (pid > 0 && vie_trim_process_memory((uint32_t)pid) == 0) {
                ok_cnt++;
            }
            if (end == p) break;
            p = end;
        }
        printf("{\"ok\":true,\"trimmed\":%d}\n", ok_cnt);
        return 0;
    }

    if (strcmp(argv[1], "--boost-pid") == 0 && argc >= 3) {
        uint32_t game_pid = (uint32_t)strtoul(argv[2], NULL, 10);
        int high_prio = 0;
        int pin_pcores = 0;
        int timer_1ms = 0;
        int power_high = 0;
        int wait_exit = 0;
        const char* trim_csv = NULL;

        for (int i = 3; i < argc; i++) {
            if (strcmp(argv[i], "--high-priority") == 0) high_prio = 1;
            else if (strcmp(argv[i], "--pcores") == 0) pin_pcores = 1;
            else if (strcmp(argv[i], "--timer1ms") == 0) timer_1ms = 1;
            else if (strcmp(argv[i], "--power-high") == 0) power_high = 1;
            else if (strcmp(argv[i], "--wait") == 0) wait_exit = 1;
            else if ((strcmp(argv[i], "--trim-pid") == 0 || strcmp(argv[i], "--trim-pids") == 0) && i + 1 < argc) {
                trim_csv = argv[++i];
            }
        }
        int rc = vie_optimize_game_process(game_pid, high_prio, pin_pcores, timer_1ms, power_high, trim_csv, wait_exit);
        printf("{\"ok\":%s,\"code\":%d}\n", rc == 0 ? "true" : "false", rc);
        return rc == 0 ? 0 : 2;
    }

    if (strcmp(argv[1], "--verify-sha1") == 0 && argc >= 3) {
        int threads = 4;
        for (int i = 3; i < argc; i++) {
            if (strcmp(argv[i], "--threads") == 0 && i + 1 < argc) {
                threads = atoi(argv[++i]);
            }
        }
        int total = 0, ok = 0, failed = 0;
        char* mismatches = NULL;
        int rc = vie_verify_sha1_batch(argv[2], threads, &total, &ok, &failed, &mismatches);
        if (rc != 0) {
            printf("{\"ok\":false,\"code\":%d}\n", rc);
            return 2;
        }
        printf("{\"ok\":true,\"total\":%d,\"matched\":%d,\"failed\":%d,\"mismatches\":%s}\n",
               total, ok, failed, mismatches ? mismatches : "[]");
        free(mismatches);
        return 0;
    }

    fputs("{\"ok\":false,\"error\":\"unknown_command\"}\n", stdout);
    return 1;
}
