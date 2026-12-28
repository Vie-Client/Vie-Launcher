#if !defined(_WIN32) && defined(__linux__) && !defined(_GNU_SOURCE)
#define _GNU_SOURCE
#endif
#include "vie_boost.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(_WIN32)
#include <windows.h>
#include <mmsystem.h>
#include <psapi.h>

#ifndef ProcessPowerThrottling
#define ProcessPowerThrottling ((PROCESS_INFORMATION_CLASS)4)
#endif

typedef struct ViePowerThrottlingState {
    ULONG Version;
    ULONG ControlMask;
    ULONG StateMask;
} ViePowerThrottlingState;

#ifndef PROCESS_POWER_THROTTLING_CURRENT_VERSION
#define PROCESS_POWER_THROTTLING_CURRENT_VERSION 1
#endif
#ifndef PROCESS_POWER_THROTTLING_EXECUTION_SPEED
#define PROCESS_POWER_THROTTLING_EXECUTION_SPEED 0x1
#endif
#ifndef PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION
#define PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION 0x4
#endif

typedef LONG (WINAPI *PFN_NtSetTimerResolution)(ULONG DesiredRes, BOOLEAN SetRes, PULONG CurrentRes);
typedef LONG (WINAPI *PFN_NtQueryTimerResolution)(PULONG MinimumRes, PULONG MaximumRes, PULONG CurrentRes);
typedef LONG (WINAPI *PFN_NtSetInformationProcess)(HANDLE ProcessHandle, ULONG InfoClass, PVOID Info, ULONG Length);
typedef LONG (WINAPI *PFN_D3DKMTSetProcessSchedulingPriorityClass)(HANDLE ProcessHandle, int PriorityClass);

typedef BOOL (WINAPI *PFN_SetProcessInformation)(
    HANDLE,
    PROCESS_INFORMATION_CLASS,
    LPVOID,
    DWORD
);

typedef DWORD (WINAPI *PFN_PowerGetActiveScheme)(HKEY, GUID**);
typedef DWORD (WINAPI *PFN_PowerSetActiveScheme)(HKEY, const GUID*);
typedef HANDLE (WINAPI *PFN_AvSetMmThreadCharacteristicsW)(LPCWSTR, LPDWORD);
typedef BOOL (WINAPI *PFN_AvRevertMmThreadCharacteristics)(HANDLE);

/* Windows built-in High Performance Power Plan GUID: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c */
static const GUID VIE_GUID_HIGH_PERF = {
    0x8c5e7fda, 0xe8bf, 0x4a96, { 0x9a, 0x85, 0xa6, 0xe2, 0x3a, 0x8c, 0x63, 0x5c }
};

static int set_hkcu_sz_utf8(const wchar_t* subkey, const char* value_name_utf8, const wchar_t* value_data) {
    if (!value_name_utf8 || value_name_utf8[0] == '\0') return -1;

    int wlen = MultiByteToWideChar(CP_UTF8, 0, value_name_utf8, -1, NULL, 0);
    if (wlen <= 0) return -1;
    wchar_t* wname = (wchar_t*)malloc((size_t)wlen * sizeof(wchar_t));
    if (!wname) return -1;
    MultiByteToWideChar(CP_UTF8, 0, value_name_utf8, -1, wname, wlen);

    HKEY hKey = NULL;
    LONG status = RegCreateKeyExW(
        HKEY_CURRENT_USER,
        subkey,
        0,
        NULL,
        REG_OPTION_NON_VOLATILE,
        KEY_SET_VALUE,
        NULL,
        &hKey,
        NULL
    );
    if (status != ERROR_SUCCESS) {
        free(wname);
        return -2;
    }

    DWORD bytes = (DWORD)((wcslen(value_data) + 1) * sizeof(wchar_t));
    status = RegSetValueExW(hKey, wname, 0, REG_SZ, (const BYTE*)value_data, bytes);
    RegCloseKey(hKey);
    free(wname);
    return (status == ERROR_SUCCESS) ? 0 : -3;
}

VIE_API int vie_set_gpu_high_perf(const char* exe_path) {
    return set_hkcu_sz_utf8(
        L"Software\\Microsoft\\DirectX\\UserGpuPreferences",
        exe_path,
        L"GpuPreference=2;"
    );
}

VIE_API int vie_set_disable_fso(const char* exe_path) {
    return set_hkcu_sz_utf8(
        L"Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers",
        exe_path,
        L"~ DISABLEDXMAXIMIZEDWINDOWEDMODE"
    );
}

VIE_API int vie_trim_process_memory(uint32_t pid) {
    if (pid == 0) return -1;
    HANDLE hProc = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_SET_QUOTA, FALSE, (DWORD)pid);
    if (!hProc) return -2;

    BOOL ok = EmptyWorkingSet(hProc);
    if (!ok) {
        ok = SetProcessWorkingSetSize(hProc, (SIZE_T)-1, (SIZE_T)-1);
    }
    CloseHandle(hProc);
    return ok ? 0 : -3;
}

static void trim_pids_csv(const char* csv) {
    if (!csv || csv[0] == '\0') return;
    const char* p = csv;
    while (*p) {
        while (*p == ',' || *p == ' ' || *p == '\t') p++;
        if (*p == '\0') break;
        char* end = NULL;
        unsigned long pid = strtoul(p, &end, 10);
        if (pid > 0) {
            vie_trim_process_memory((uint32_t)pid);
        }
        if (end == p) break;
        p = end;
    }
}

static void disable_eco_qos(HANDLE hGame) {
    HMODULE hKernel = GetModuleHandleW(L"kernel32.dll");
    if (!hKernel) return;
    PFN_SetProcessInformation fn =
        (PFN_SetProcessInformation)(void*)GetProcAddress(hKernel, "SetProcessInformation");
    if (!fn) return;
    ViePowerThrottlingState pts;
    memset(&pts, 0, sizeof(pts));
    pts.Version = PROCESS_POWER_THROTTLING_CURRENT_VERSION;
    pts.ControlMask = PROCESS_POWER_THROTTLING_EXECUTION_SPEED | PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION;
    pts.StateMask = 0;
    fn(hGame, ProcessPowerThrottling, &pts, sizeof(pts));
}

static void boost_io_and_gpu_priority(HANDLE hGame) {
    HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
    if (hNtdll) {
        PFN_NtSetInformationProcess fnSetInfo =
            (PFN_NtSetInformationProcess)(void*)GetProcAddress(hNtdll, "NtSetInformationProcess");
        if (fnSetInfo) {
            /* ProcessIoPriority = 33, IoPriorityHigh = 2 */
            ULONG ioHigh = 2;
            fnSetInfo(hGame, 33, &ioHigh, sizeof(ioHigh));
        }
    }
    HMODULE hGdi = LoadLibraryW(L"gdi32.dll");
    if (hGdi) {
        PFN_D3DKMTSetProcessSchedulingPriorityClass fnGpuPrio =
            (PFN_D3DKMTSetProcessSchedulingPriorityClass)(void*)GetProcAddress(
                hGdi, "D3DKMTSetProcessSchedulingPriorityClass"
            );
        if (fnGpuPrio) {
            /* D3DKMT_SCHEDULINGPRIORITYCLASS_HIGH = 4 */
            fnGpuPrio(hGame, 4);
        }
        FreeLibrary(hGdi);
    }
}

static uint64_t filetime_to_u64(const FILETIME* ft) {
    return (((uint64_t)ft->dwHighDateTime) << 32) | (uint64_t)ft->dwLowDateTime;
}

VIE_API int vie_sample_telemetry(uint32_t game_pid, VieTelemetry* out_info) {
    if (!out_info) return -1;
    memset(out_info, 0, sizeof(*out_info));
    out_info->game_pid = game_pid;

    MEMORYSTATUSEX ms;
    ms.dwLength = sizeof(ms);
    if (GlobalMemoryStatusEx(&ms)) {
        out_info->total_ram_mb = (uint64_t)(ms.ullTotalPhys / (1024ULL * 1024ULL));
        out_info->avail_ram_mb = (uint64_t)(ms.ullAvailPhys / (1024ULL * 1024ULL));
        if (out_info->total_ram_mb >= out_info->avail_ram_mb) {
            out_info->used_ram_mb = out_info->total_ram_mb - out_info->avail_ram_mb;
        }
    }

    FILETIME idle1, kern1, user1, idle2, kern2, user2;
    if (GetSystemTimes(&idle1, &kern1, &user1)) {
        Sleep(60);
        if (GetSystemTimes(&idle2, &kern2, &user2)) {
            uint64_t idle_d = filetime_to_u64(&idle2) - filetime_to_u64(&idle1);
            uint64_t kern_d = filetime_to_u64(&kern2) - filetime_to_u64(&kern1);
            uint64_t user_d = filetime_to_u64(&user2) - filetime_to_u64(&user1);
            uint64_t total_d = kern_d + user_d;
            if (total_d > 0 && total_d >= idle_d) {
                out_info->cpu_load_pct = (double)(total_d - idle_d) * 100.0 / (double)total_d;
                if (out_info->cpu_load_pct < 0.0) out_info->cpu_load_pct = 0.0;
                if (out_info->cpu_load_pct > 100.0) out_info->cpu_load_pct = 100.0;
            }
        }
    }

    if (game_pid > 0) {
        HANDLE hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, FALSE, (DWORD)game_pid);
        if (hProc) {
            PROCESS_MEMORY_COUNTERS pmc;
            memset(&pmc, 0, sizeof(pmc));
            if (GetProcessMemoryInfo(hProc, &pmc, sizeof(pmc))) {
                out_info->game_ram_mb = (uint64_t)(pmc.WorkingSetSize / (1024ULL * 1024ULL));
            }
            CloseHandle(hProc);
        }
    }

    HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
    if (hNtdll) {
        PFN_NtQueryTimerResolution fnQuery =
            (PFN_NtQueryTimerResolution)(void*)GetProcAddress(hNtdll, "NtQueryTimerResolution");
        if (fnQuery) {
            ULONG minRes = 0, maxRes = 0, curRes = 0;
            if (fnQuery(&minRes, &maxRes, &curRes) == 0 && curRes > 0) {
                out_info->timer_res_us = (uint32_t)(curRes / 10UL);
            }
        }
    }
    return 0;
}

VIE_API int vie_optimize_game_process(
    uint32_t game_pid,
    int high_priority,
    int pin_pcores,
    int timer_1ms,
    int power_high,
    const char* trim_pids_csv_arg,
    int wait_until_exit
) {
    if (trim_pids_csv_arg && trim_pids_csv_arg[0] != '\0') {
        trim_pids_csv(trim_pids_csv_arg);
    }

    HANDLE hGame = NULL;
    if (game_pid > 0) {
        hGame = OpenProcess(
            PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION | SYNCHRONIZE,
            FALSE,
            (DWORD)game_pid
        );
    }

    if (hGame) {
        disable_eco_qos(hGame);
        if (high_priority) {
            SetPriorityClass(hGame, HIGH_PRIORITY_CLASS);
            boost_io_and_gpu_priority(hGame);
        }
        if (pin_pcores) {
            VieHardwareInfo hw;
            if (vie_probe_hardware(&hw) == 0) {
                DWORD_PTR proc_mask = 0;
                DWORD_PTR sys_mask = 0;
                if (GetProcessAffinityMask(hGame, &proc_mask, &sys_mask)) {
                    DWORD_PTR target = 0;
                    if (hw.is_hybrid_cpu && hw.p_core_mask != 0) {
                        target = (DWORD_PTR)hw.p_core_mask & sys_mask;
                    } else if (hw.logical_cores >= 4) {
                        target = sys_mask & ~((DWORD_PTR)1);
                    }
                    if (target != 0) {
                        SetProcessAffinityMask(hGame, target);
                    }
                }
            }
        }
    }

    HMODULE hPowr = NULL;
    PFN_PowerSetActiveScheme fnPowerSet = NULL;
    GUID* saved_scheme = NULL;
    int power_changed = 0;
    if (power_high) {
        hPowr = LoadLibraryW(L"powrprof.dll");
        if (hPowr) {
            PFN_PowerGetActiveScheme fnPowerGet =
                (PFN_PowerGetActiveScheme)(void*)GetProcAddress(hPowr, "PowerGetActiveScheme");
            fnPowerSet =
                (PFN_PowerSetActiveScheme)(void*)GetProcAddress(hPowr, "PowerSetActiveScheme");
            if (fnPowerGet && fnPowerSet) {
                if (fnPowerGet(NULL, &saved_scheme) == ERROR_SUCCESS && saved_scheme != NULL) {
                    if (memcmp(saved_scheme, &VIE_GUID_HIGH_PERF, sizeof(GUID)) != 0) {
                        if (fnPowerSet(NULL, &VIE_GUID_HIGH_PERF) == ERROR_SUCCESS) {
                            power_changed = 1;
                        }
                    }
                }
            }
        }
    }

    HMODULE hAvrt = LoadLibraryW(L"avrt.dll");
    HANDLE hMmcss = NULL;
    PFN_AvRevertMmThreadCharacteristics fnAvRevert = NULL;
    if (hAvrt) {
        PFN_AvSetMmThreadCharacteristicsW fnAvSet =
            (PFN_AvSetMmThreadCharacteristicsW)(void*)GetProcAddress(hAvrt, "AvSetMmThreadCharacteristicsW");
        fnAvRevert =
            (PFN_AvRevertMmThreadCharacteristics)(void*)GetProcAddress(hAvrt, "AvRevertMmThreadCharacteristics");
        if (fnAvSet) {
            DWORD task_idx = 0;
            hMmcss = fnAvSet(L"Games", &task_idx);
        }
    }

    int timer_active = 0;
    int nt_timer_active = 0;
    PFN_NtSetTimerResolution fnSetTimerRes = NULL;
    if (timer_1ms) {
        if (timeBeginPeriod(1) == TIMERR_NOERROR) {
            timer_active = 1;
        }
        HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
        if (hNtdll) {
            fnSetTimerRes = (PFN_NtSetTimerResolution)(void*)GetProcAddress(hNtdll, "NtSetTimerResolution");
            if (fnSetTimerRes) {
                ULONG actualRes = 0;
                if (fnSetTimerRes(5000, TRUE, &actualRes) == 0) {
                    nt_timer_active = 1;
                }
            }
        }
    }

    if (wait_until_exit && hGame) {
        WaitForSingleObject(hGame, INFINITE);
    }

    if (nt_timer_active && fnSetTimerRes) {
        ULONG actualRes = 0;
        fnSetTimerRes(5000, FALSE, &actualRes);
    }
    if (timer_active) {
        timeEndPeriod(1);
    }
    if (power_changed && fnPowerSet && saved_scheme) {
        fnPowerSet(NULL, saved_scheme);
    }
    if (saved_scheme) {
        LocalFree(saved_scheme);
    }
    if (hPowr) {
        FreeLibrary(hPowr);
    }
    if (hMmcss && fnAvRevert) {
        fnAvRevert(hMmcss);
    }
    if (hAvrt) {
        FreeLibrary(hAvrt);
    }
    if (hGame) {
        CloseHandle(hGame);
    }
    return 0;
}

#else /* POSIX */
#if defined(__linux__) && !defined(_GNU_SOURCE)
#define _GNU_SOURCE
#endif
#include <sys/resource.h>
#include <unistd.h>
#include <signal.h>
#if defined(__APPLE__)
#include <sys/sysctl.h>
#include <mach/mach.h>
#include <mach/mach_host.h>
#include <libproc.h>
#elif defined(__linux__)
#include <sched.h>

static int read_proc_stat_cpu(unsigned long long* out_total, unsigned long long* out_idle) {
    FILE* fp = fopen("/proc/stat", "r");
    if (!fp) return -1;
    char line[512];
    int ok = -1;
    if (fgets(line, sizeof(line), fp)) {
        unsigned long long user = 0, nice = 0, sys = 0, idle = 0, iowait = 0, irq = 0, softirq = 0, steal = 0;
        int n = sscanf(line, "cpu  %llu %llu %llu %llu %llu %llu %llu %llu",
                       &user, &nice, &sys, &idle, &iowait, &irq, &softirq, &steal);
        if (n >= 4) {
            *out_idle = idle + iowait;
            *out_total = user + nice + sys + idle + iowait + irq + softirq + steal;
            ok = 0;
        }
    }
    fclose(fp);
    return ok;
}
#endif

VIE_API int vie_sample_telemetry(uint32_t game_pid, VieTelemetry* out_info) {
    if (!out_info) return -1;
    memset(out_info, 0, sizeof(*out_info));
    out_info->game_pid = game_pid;

#if defined(__APPLE__)
    uint64_t mem_bytes = 0;
    size_t sz = sizeof(mem_bytes);
    if (sysctlbyname("hw.memsize", &mem_bytes, &sz, NULL, 0) == 0) {
        out_info->total_ram_mb = mem_bytes / (1024ULL * 1024ULL);
    }

    vm_size_t page_size = 4096;
    host_page_size(mach_host_self(), &page_size);
    vm_statistics64_data_t vm_stat;
    mach_msg_type_number_t vm_count = HOST_VM_INFO64_COUNT;
    if (host_statistics64(mach_host_self(), HOST_VM_INFO64, (host_info64_t)&vm_stat, &vm_count) == KERN_SUCCESS) {
        uint64_t avail_bytes = ((uint64_t)vm_stat.free_count + (uint64_t)vm_stat.inactive_count) * (uint64_t)page_size;
        out_info->avail_ram_mb = avail_bytes / (1024ULL * 1024ULL);
        if (out_info->total_ram_mb >= out_info->avail_ram_mb) {
            out_info->used_ram_mb = out_info->total_ram_mb - out_info->avail_ram_mb;
        }
    }

    host_cpu_load_info_data_t cpu1, cpu2;
    mach_msg_type_number_t ccount = HOST_CPU_LOAD_INFO_COUNT;
    if (host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, (host_info_t)&cpu1, &ccount) == KERN_SUCCESS) {
        usleep(60000);
        ccount = HOST_CPU_LOAD_INFO_COUNT;
        if (host_statistics(mach_host_self(), HOST_CPU_LOAD_INFO, (host_info_t)&cpu2, &ccount) == KERN_SUCCESS) {
            uint64_t user_d = (uint64_t)(cpu2.cpu_ticks[CPU_STATE_USER] - cpu1.cpu_ticks[CPU_STATE_USER]);
            uint64_t sys_d  = (uint64_t)(cpu2.cpu_ticks[CPU_STATE_SYSTEM] - cpu1.cpu_ticks[CPU_STATE_SYSTEM]);
            uint64_t nice_d = (uint64_t)(cpu2.cpu_ticks[CPU_STATE_NICE] - cpu1.cpu_ticks[CPU_STATE_NICE]);
            uint64_t idle_d = (uint64_t)(cpu2.cpu_ticks[CPU_STATE_IDLE] - cpu1.cpu_ticks[CPU_STATE_IDLE]);
            uint64_t total_d = user_d + sys_d + nice_d + idle_d;
            if (total_d > 0) {
                out_info->cpu_load_pct = (double)(total_d - idle_d) * 100.0 / (double)total_d;
                if (out_info->cpu_load_pct < 0.0) out_info->cpu_load_pct = 0.0;
                if (out_info->cpu_load_pct > 100.0) out_info->cpu_load_pct = 100.0;
            }
        }
    }

    if (game_pid > 0) {
        struct proc_taskinfo ti;
        memset(&ti, 0, sizeof(ti));
        int ret = proc_pidinfo((int)game_pid, PROC_PIDTASKINFO, 0, &ti, (int)sizeof(ti));
        if (ret == (int)sizeof(ti)) {
            out_info->game_ram_mb = (uint64_t)(ti.pti_resident_size / (1024ULL * 1024ULL));
        }
    }
#elif defined(__linux__)
    FILE* fp = fopen("/proc/meminfo", "r");
    if (fp) {
        char line[256];
        while (fgets(line, sizeof(line), fp)) {
            unsigned long long kb = 0;
            if (sscanf(line, "MemTotal: %llu kB", &kb) == 1) {
                out_info->total_ram_mb = kb / 1024ULL;
            } else if (sscanf(line, "MemAvailable: %llu kB", &kb) == 1) {
                out_info->avail_ram_mb = kb / 1024ULL;
            }
        }
        fclose(fp);
        if (out_info->total_ram_mb >= out_info->avail_ram_mb) {
            out_info->used_ram_mb = out_info->total_ram_mb - out_info->avail_ram_mb;
        }
    }

    unsigned long long tot1 = 0, idle1 = 0, tot2 = 0, idle2 = 0;
    if (read_proc_stat_cpu(&tot1, &idle1) == 0) {
        usleep(45000);
        if (read_proc_stat_cpu(&tot2, &idle2) == 0 && tot2 > tot1) {
            unsigned long long dt = tot2 - tot1;
            unsigned long long di = (idle2 >= idle1) ? (idle2 - idle1) : 0;
            out_info->cpu_load_pct = (double)(dt - di) * 100.0 / (double)dt;
            if (out_info->cpu_load_pct < 0.0) out_info->cpu_load_pct = 0.0;
            if (out_info->cpu_load_pct > 100.0) out_info->cpu_load_pct = 100.0;
        }
    }

    uint32_t target_pid = game_pid > 0 ? game_pid : (uint32_t)getpid();
    char statm_path[64];
    snprintf(statm_path, sizeof(statm_path), "/proc/%u/statm", target_pid);
    FILE* sp = fopen(statm_path, "r");
    if (sp) {
        unsigned long long size_pages = 0, rss_pages = 0;
        if (fscanf(sp, "%llu %llu", &size_pages, &rss_pages) == 2) {
            long page_sz = sysconf(_SC_PAGESIZE);
            if (page_sz > 0) {
                out_info->game_ram_mb = (rss_pages * (unsigned long long)page_sz) / (1024ULL * 1024ULL);
            }
        }
        fclose(sp);
    }
#endif
    return 0;
}

VIE_API int vie_set_gpu_high_perf(const char* exe_path) {
    (void)exe_path;
    return 0;
}

VIE_API int vie_set_disable_fso(const char* exe_path) {
    (void)exe_path;
    return 0;
}

VIE_API int vie_trim_process_memory(uint32_t pid) {
    (void)pid;
    return 0;
}

VIE_API int vie_optimize_game_process(
    uint32_t game_pid,
    int high_priority,
    int pin_pcores,
    int timer_1ms,
    int power_high,
    const char* trim_pids_csv_arg,
    int wait_until_exit
) {
    (void)timer_1ms;
    (void)power_high;
    (void)trim_pids_csv_arg;

    if (game_pid > 0 && high_priority) {
        setpriority(PRIO_PROCESS, (id_t)game_pid, -5);
    }
#if defined(__linux__) && !defined(__ANDROID__)
    if (game_pid > 0 && pin_pcores) {
        long ncpu = sysconf(_SC_NPROCESSORS_ONLN);
        if (ncpu >= 4) {
            cpu_set_t mask;
            CPU_ZERO(&mask);
            for (int i = 1; i < (int)ncpu && i < CPU_SETSIZE; i++) {
                CPU_SET(i, &mask);
            }
            sched_setaffinity((pid_t)game_pid, sizeof(cpu_set_t), &mask);
        }
    }
#else
    (void)pin_pcores;
#endif
    if (wait_until_exit && game_pid > 0) {
        while (kill((pid_t)game_pid, 0) == 0) {
            sleep(2);
        }
    }
    return 0;
}
#endif
