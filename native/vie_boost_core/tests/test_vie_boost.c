#ifdef NDEBUG
#undef NDEBUG
#endif
#include "vie_boost.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    /* 1. RFC 3174 SHA-1 test vectors */
    char hex[41];
    assert(vie_sha1_bytes((const uint8_t*)"", 0, hex) == 0);
    assert(strcmp(hex, "da39a3ee5e6b4b0d3255bfef95601890afd80709") == 0);

    assert(vie_sha1_bytes((const uint8_t*)"abc", 3, hex) == 0);
    assert(strcmp(hex, "a9993e364706816aba3e25717850c26c9cd0d89d") == 0);

    /* 2. Hardware probe sanity */
    VieHardwareInfo hw;
    assert(vie_probe_hardware(&hw) == 0);
    assert(hw.logical_cores >= 1);
    assert(hw.physical_cores >= 1);
    assert(hw.total_ram_mb >= 512);
    assert(hw.gpu_name[0] != '\0');
    assert(hw.os_name[0] != '\0');

    /* 3. File SHA-1 + batch verification */
    const char* f1 = "vie_test_tmp_1.bin";
    const char* f2 = "vie_test_tmp_2.bin";
    const char* mf = "vie_test_manifest.tsv";

    FILE* fp = fopen(f1, "wb");
    assert(fp != NULL);
    fputs("abc", fp);
    fclose(fp);

    fp = fopen(f2, "wb");
    assert(fp != NULL);
    fputs("xyz", fp);
    fclose(fp);

    assert(vie_sha1_file(f1, hex) == 0);
    assert(strcmp(hex, "a9993e364706816aba3e25717850c26c9cd0d89d") == 0);

    fp = fopen(mf, "wb");
    assert(fp != NULL);
    fprintf(fp, "a9993e364706816aba3e25717850c26c9cd0d89d\t%s\n", f1);
    fprintf(fp, "0000000000000000000000000000000000000000\t%s\n", f2);
    fclose(fp);

    int total = 0, ok = 0, failed = 0;
    char* mismatches = NULL;
    assert(vie_verify_sha1_batch(mf, 2, &total, &ok, &failed, &mismatches) == 0);
    assert(total == 2);
    assert(ok == 1);
    assert(failed == 1);
    assert(mismatches != NULL && strstr(mismatches, f2) != NULL);
    free(mismatches);

    remove(f1);
    remove(f2);
    remove(mf);

    printf("[OK] test_vie_boost passed (cores=%d/%d, p=%d, e=%d, ram=%lluMB, gpu=%s)\n",
           hw.physical_cores, hw.logical_cores, hw.p_core_count, hw.e_core_count,
           (unsigned long long)hw.total_ram_mb, hw.gpu_name);
    return 0;
}
