#include "vie_boost.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(_WIN32)
#include <windows.h>

static void probe_cpu_topology(VieHardwareInfo* info) {
    SYSTEM_INFO si;
    GetSystemInfo(&si);
    info->logical_cores = (int32_t)si.dwNumberOfProcessors;
    if (info->logical_cores < 1) {
        info->logical_cores = 1;
    }

    DWORD buf_len = 0;
    GetLogicalProcessorInformationEx(RelationProcessorCore, NULL, &buf_len);
    if (buf_len == 0) {
        info->physical_cores = info->logical_cores;
        info->p_core_count = info->logical_cores;
        info->e_core_count = 0;
        info->is_hybrid_cpu = 0;
        return;
    }

    uint8_t* buf = (uint8_t*)malloc(buf_len);
    if (!buf) {
        info->physical_cores = info->logical_cores;
        info->p_core_count = info->logical_cores;
        return;
    }

    if (!GetLogicalProcessorInformationEx(RelationProcessorCore, (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)buf, &buf_len)) {
        free(buf);
        info->physical_cores = info->logical_cores;
        info->p_core_count = info->logical_cores;
        return;
    }

    BYTE max_eff = 0;
    BYTE min_eff = 255;
    int phys = 0;

    DWORD offset = 0;
    while (offset < buf_len) {
        PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX item = (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)(buf + offset);
        if (item->Relationship == RelationProcessorCore) {
            phys++;
            BYTE eff = item->Processor.EfficiencyClass;
            if (eff > max_eff) max_eff = eff;
            if (eff < min_eff) min_eff = eff;
        }
        if (item->Size == 0) break;
        offset += item->Size;
    }

    int p_count = 0;
    int e_count = 0;
    uint64_t p_mask = 0;
    int is_hybrid = (phys > 0 && max_eff > min_eff) ? 1 : 0;

    offset = 0;
    while (offset < buf_len) {
        PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX item = (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)(buf + offset);
        if (item->Relationship == RelationProcessorCore) {
            BYTE eff = item->Processor.EfficiencyClass;
            uint64_t mask = 0;
            for (WORD g = 0; g < item->Processor.GroupCount; g++) {
                GROUP_AFFINITY ga = item->Processor.GroupMask[g];
                if (ga.Group == 0) {
                    mask |= (uint64_t)ga.Mask;
                }
            }
            if (!is_hybrid || eff == max_eff) {
                p_count++;
                p_mask |= mask;
            } else {
                e_count++;
            }
        }
        if (item->Size == 0) break;
        offset += item->Size;
    }

    free(buf);

    info->physical_cores = phys > 0 ? phys : info->logical_cores;
    info->p_core_count = p_count > 0 ? p_count : info->physical_cores;
    info->e_core_count = e_count;
    info->p_core_mask = p_mask;
    info->is_hybrid_cpu = is_hybrid;
}

static void probe_gpu_windows(char out_gpu[128]) {
    DISPLAY_DEVICEW dd;
    memset(&dd, 0, sizeof(dd));
    dd.cb = sizeof(dd);
    char fallback[128] = "Unknown GPU";

    for (DWORD i = 0; EnumDisplayDevicesW(NULL, i, &dd, 0); i++) {
        if ((dd.StateFlags & DISPLAY_DEVICE_MIRRORING_DRIVER) != 0) {
            memset(&dd, 0, sizeof(dd));
            dd.cb = sizeof(dd);
            continue;
        }
        char name_utf8[128];
        int n = WideCharToMultiByte(CP_UTF8, 0, dd.DeviceString, -1, name_utf8, sizeof(name_utf8), NULL, NULL);
        if (n > 1) {
            if ((dd.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE) != 0) {
                snprintf(out_gpu, 128, "%s", name_utf8);
                return;
            }
            if (strcmp(fallback, "Unknown GPU") == 0) {
                snprintf(fallback, sizeof(fallback), "%s", name_utf8);
            }
        }
        memset(&dd, 0, sizeof(dd));
        dd.cb = sizeof(dd);
    }
    snprintf(out_gpu, 128, "%s", fallback);
}

VIE_API int vie_probe_hardware(VieHardwareInfo* out_info) {
    if (!out_info) return -1;
    memset(out_info, 0, sizeof(*out_info));

    probe_cpu_topology(out_info);

    MEMORYSTATUSEX ms;
    memset(&ms, 0, sizeof(ms));
    ms.dwLength = sizeof(ms);
    if (GlobalMemoryStatusEx(&ms)) {
        out_info->total_ram_mb = (uint64_t)(ms.ullTotalPhys / (1024ULL * 1024ULL));
        out_info->avail_ram_mb = (uint64_t)(ms.ullAvailPhys / (1024ULL * 1024ULL));
    }

    probe_gpu_windows(out_info->gpu_name);
    snprintf(out_info->os_name, sizeof(out_info->os_name), "Windows");

#if defined(_M_X64) || defined(__x86_64__)
    snprintf(out_info->arch, sizeof(out_info->arch), "x64");
#elif defined(_M_ARM64) || defined(__aarch64__)
    snprintf(out_info->arch, sizeof(out_info->arch), "arm64");
#else
    snprintf(out_info->arch, sizeof(out_info->arch), "x86");
#endif

    return 0;
}

#else /* POSIX: Linux / macOS / Android */
#include <unistd.h>
#if defined(__APPLE__)
#include <sys/sysctl.h>
#include <mach/mach.h>
#include <mach/mach_host.h>
#endif

VIE_API int vie_probe_hardware(VieHardwareInfo* out_info) {
    if (!out_info) return -1;
    memset(out_info, 0, sizeof(*out_info));

    long ncpu = sysconf(_SC_NPROCESSORS_ONLN);
    if (ncpu < 1) ncpu = 1;
    out_info->logical_cores = (int32_t)ncpu;
    out_info->physical_cores = (int32_t)ncpu;
    out_info->p_core_count = (int32_t)ncpu;
    out_info->e_core_count = 0;
    out_info->is_hybrid_cpu = 0;

#if defined(__APPLE__)
    uint64_t mem_bytes = 0;
    size_t sz = sizeof(mem_bytes);
    if (sysctlbyname("hw.memsize", &mem_bytes, &sz, NULL, 0) == 0) {
        out_info->total_ram_mb = mem_bytes / (1024ULL * 1024ULL);
        out_info->avail_ram_mb = out_info->total_ram_mb / 2;
    }

    int32_t phys_cpu = 0;
    sz = sizeof(phys_cpu);
    if (sysctlbyname("hw.physicalcpu", &phys_cpu, &sz, NULL, 0) == 0 && phys_cpu > 0) {
        out_info->physical_cores = phys_cpu;
    }

    int32_t p_cores = 0;
    int32_t e_cores = 0;
    sz = sizeof(p_cores);
    int has_p = (sysctlbyname("hw.perflevel0.physicalcpu", &p_cores, &sz, NULL, 0) == 0 && p_cores > 0);
    sz = sizeof(e_cores);
    int has_e = (sysctlbyname("hw.perflevel1.physicalcpu", &e_cores, &sz, NULL, 0) == 0 && e_cores > 0);
    if (has_p) {
        out_info->p_core_count = p_cores;
        out_info->e_core_count = has_e ? e_cores : 0;
        out_info->is_hybrid_cpu = has_e ? 1 : 0;
    } else {
        out_info->p_core_count = out_info->physical_cores;
    }

    vm_size_t page_size = 4096;
    host_page_size(mach_host_self(), &page_size);
    vm_statistics64_data_t vm_stat;
    mach_msg_type_number_t count = HOST_VM_INFO64_COUNT;
    if (host_statistics64(mach_host_self(), HOST_VM_INFO64, (host_info64_t)&vm_stat, &count) == KERN_SUCCESS) {
        uint64_t avail_bytes = ((uint64_t)vm_stat.free_count + (uint64_t)vm_stat.inactive_count) * (uint64_t)page_size;
        out_info->avail_ram_mb = avail_bytes / (1024ULL * 1024ULL);
    }

    char brand[128] = {0};
    sz = sizeof(brand) - 1;
    if (sysctlbyname("machdep.cpu.brand_string", brand, &sz, NULL, 0) == 0 && brand[0] != '\0') {
        if (strstr(brand, "Apple") != NULL) {
            snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "%s Metal GPU", brand);
        } else {
            snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "macOS Metal GPU (%s)", brand);
        }
    } else {
        snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "Apple Metal GPU");
    }
    snprintf(out_info->os_name, sizeof(out_info->os_name), "macOS");
#else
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
    }

    FILE* cpu_fp = fopen("/proc/cpuinfo", "r");
    if (cpu_fp) {
        char line[256];
        int phys_cores = 0;
        while (fgets(line, sizeof(line), cpu_fp)) {
            int c = 0;
            if (sscanf(line, "cpu cores : %d", &c) == 1 && c > phys_cores) {
                phys_cores = c;
            }
        }
        fclose(cpu_fp);
        if (phys_cores > 0) {
            out_info->physical_cores = phys_cores;
            out_info->p_core_count = phys_cores;
        }
    }
#if defined(__ANDROID__)
    snprintf(out_info->os_name, sizeof(out_info->os_name), "Android");
    snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "Mobile GPU");
#else
    snprintf(out_info->os_name, sizeof(out_info->os_name), "Linux");
    snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "OpenGL / Vulkan GPU");
    FILE* gpu_fp = fopen("/sys/class/drm/card0/device/uevent", "r");
    if (gpu_fp) {
        char line[256];
        while (fgets(line, sizeof(line), gpu_fp)) {
            if (strstr(line, "PCI_ID=10DE:") != NULL) {
                snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "NVIDIA GPU (Linux)");
                break;
            } else if (strstr(line, "PCI_ID=1002:") != NULL) {
                snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "AMD Radeon GPU (Linux)");
                break;
            } else if (strstr(line, "PCI_ID=8086:") != NULL) {
                snprintf(out_info->gpu_name, sizeof(out_info->gpu_name), "Intel GPU (Linux)");
                break;
            }
        }
        fclose(gpu_fp);
    }
#endif
#endif

#if defined(__aarch64__)
    snprintf(out_info->arch, sizeof(out_info->arch), "arm64");
#elif defined(__x86_64__)
    snprintf(out_info->arch, sizeof(out_info->arch), "x64");
#else
    snprintf(out_info->arch, sizeof(out_info->arch), "unknown");
#endif

    return 0;
}
#endif
