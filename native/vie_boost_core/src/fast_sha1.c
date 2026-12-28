#if !defined(_WIN32) && !defined(_GNU_SOURCE)
#define _GNU_SOURCE
#endif
#include "vie_boost.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(_WIN32)
#include <windows.h>
#include <process.h>
#else
#include <pthread.h>
#endif

/* Clean RFC 3174 SHA-1 implementation */
typedef struct {
    uint32_t state[5];
    uint64_t bit_count;
    uint8_t buffer[64];
} Sha1Ctx;

static inline uint32_t rol32(uint32_t x, unsigned int n) {
    return (x << n) | (x >> (32U - n));
}

static void sha1_transform(uint32_t state[5], const uint8_t block[64]) {
    uint32_t w[80];
    for (int i = 0; i < 16; i++) {
        w[i] = ((uint32_t)block[i * 4] << 24)
             | ((uint32_t)block[i * 4 + 1] << 16)
             | ((uint32_t)block[i * 4 + 2] << 8)
             | ((uint32_t)block[i * 4 + 3]);
    }
    for (int i = 16; i < 80; i++) {
        w[i] = rol32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    }

    uint32_t a = state[0];
    uint32_t b = state[1];
    uint32_t c = state[2];
    uint32_t d = state[3];
    uint32_t e = state[4];

    for (int i = 0; i < 80; i++) {
        uint32_t f, k;
        if (i < 20) {
            f = (b & c) | ((~b) & d);
            k = 0x5A827999U;
        } else if (i < 40) {
            f = b ^ c ^ d;
            k = 0x6ED9EBA1U;
        } else if (i < 60) {
            f = (b & c) | (b & d) | (c & d);
            k = 0x8F1BBCDCU;
        } else {
            f = b ^ c ^ d;
            k = 0xCA62C1D6U;
        }
        uint32_t temp = rol32(a, 5) + f + e + k + w[i];
        e = d;
        d = c;
        c = rol32(b, 30);
        b = a;
        a = temp;
    }

    state[0] += a;
    state[1] += b;
    state[2] += c;
    state[3] += d;
    state[4] += e;
}

static void sha1_init(Sha1Ctx* ctx) {
    ctx->state[0] = 0x67452301U;
    ctx->state[1] = 0xEFCDAB89U;
    ctx->state[2] = 0x98BADCFEU;
    ctx->state[3] = 0x10325476U;
    ctx->state[4] = 0xC3D2E1F0U;
    ctx->bit_count = 0;
    memset(ctx->buffer, 0, sizeof(ctx->buffer));
}

static void sha1_update(Sha1Ctx* ctx, const uint8_t* data, size_t len) {
    size_t idx = (size_t)((ctx->bit_count >> 3) & 63U);
    ctx->bit_count += (uint64_t)len << 3;

    size_t part_len = 64U - idx;
    size_t i = 0;
    if (len >= part_len) {
        memcpy(&ctx->buffer[idx], data, part_len);
        sha1_transform(ctx->state, ctx->buffer);
        for (i = part_len; i + 63U < len; i += 64U) {
            sha1_transform(ctx->state, &data[i]);
        }
        idx = 0;
    }
    memcpy(&ctx->buffer[idx], &data[i], len - i);
}

static void sha1_final(Sha1Ctx* ctx, uint8_t digest[20]) {
    uint8_t bits[8];
    uint64_t bc = ctx->bit_count;
    for (int i = 7; i >= 0; i--) {
        bits[i] = (uint8_t)(bc & 0xFFU);
        bc >>= 8;
    }

    size_t idx = (size_t)((ctx->bit_count >> 3) & 63U);
    size_t pad_len = (idx < 56U) ? (56U - idx) : (120U - idx);
    uint8_t pad[128];
    memset(pad, 0, sizeof(pad));
    pad[0] = 0x80U;
    sha1_update(ctx, pad, pad_len);
    sha1_update(ctx, bits, 8U);

    for (int i = 0; i < 5; i++) {
        digest[i * 4]     = (uint8_t)((ctx->state[i] >> 24) & 0xFFU);
        digest[i * 4 + 1] = (uint8_t)((ctx->state[i] >> 16) & 0xFFU);
        digest[i * 4 + 2] = (uint8_t)((ctx->state[i] >> 8) & 0xFFU);
        digest[i * 4 + 3] = (uint8_t)(ctx->state[i] & 0xFFU);
    }
}

static void digest_to_hex(const uint8_t digest[20], char out_hex[41]) {
    static const char* HEX = "0123456789abcdef";
    for (int i = 0; i < 20; i++) {
        out_hex[i * 2]     = HEX[(digest[i] >> 4) & 0x0F];
        out_hex[i * 2 + 1] = HEX[digest[i] & 0x0F];
    }
    out_hex[40] = '\0';
}

VIE_API int vie_sha1_bytes(const uint8_t* data, uint64_t len, char out_hex[41]) {
    if (!out_hex) return -1;
    Sha1Ctx ctx;
    sha1_init(&ctx);
    if (data && len > 0) {
        sha1_update(&ctx, data, (size_t)len);
    }
    uint8_t digest[20];
    sha1_final(&ctx, digest);
    digest_to_hex(digest, out_hex);
    return 0;
}

static FILE* open_utf8_rb(const char* path) {
#if defined(_WIN32)
    int wlen = MultiByteToWideChar(CP_UTF8, 0, path, -1, NULL, 0);
    if (wlen <= 0) return NULL;
    wchar_t* wpath = (wchar_t*)malloc((size_t)wlen * sizeof(wchar_t));
    if (!wpath) return NULL;
    MultiByteToWideChar(CP_UTF8, 0, path, -1, wpath, wlen);
    FILE* fp = _wfopen(wpath, L"rb");
    free(wpath);
    return fp;
#else
    return fopen(path, "rb");
#endif
}

VIE_API int vie_sha1_file(const char* path, char out_hex[41]) {
    if (!path || !out_hex) return -1;
    FILE* fp = open_utf8_rb(path);
    if (!fp) return -2;

    Sha1Ctx ctx;
    sha1_init(&ctx);
    uint8_t buf[32768];
    size_t n;
    while ((n = fread(buf, 1, sizeof(buf), fp)) > 0) {
        sha1_update(&ctx, buf, n);
    }
    int ferr = ferror(fp);
    fclose(fp);
    if (ferr) return -3;

    uint8_t digest[20];
    sha1_final(&ctx, digest);
    digest_to_hex(digest, out_hex);
    return 0;
}

typedef struct {
    char expected[41];
    char* path;
    int matched;
} VerifyItem;

typedef struct {
    VerifyItem* items;
    int count;
    volatile long next_index;
} VerifyPool;

static void lowercase_str(char* s) {
    for (; *s; ++s) {
        *s = (char)tolower((unsigned char)*s);
    }
}

static void run_verify_worker(VerifyPool* pool) {
    for (;;) {
        long idx;
#if defined(_WIN32)
        idx = InterlockedIncrement(&pool->next_index) - 1;
#else
        idx = __sync_fetch_and_add(&pool->next_index, 1);
#endif
        if (idx >= pool->count) break;
        char actual[41];
        if (vie_sha1_file(pool->items[idx].path, actual) == 0
            && strcmp(actual, pool->items[idx].expected) == 0) {
            pool->items[idx].matched = 1;
        } else {
            pool->items[idx].matched = 0;
        }
    }
}

#if defined(_WIN32)
static unsigned __stdcall win_worker_proc(void* arg) {
    run_verify_worker((VerifyPool*)arg);
    return 0;
}
#else
static void* posix_worker_proc(void* arg) {
    run_verify_worker((VerifyPool*)arg);
    return NULL;
}
#endif

static void append_json_escaped(char** buf, size_t* len, size_t* cap, const char* s) {
    for (const char* p = s; *p; ++p) {
        unsigned char c = (unsigned char)*p;
        const char* esc = NULL;
        char tmp[8];
        if (c == '"') esc = "\\\"";
        else if (c == '\\') esc = "\\\\";
        else if (c == '\n') esc = "\\n";
        else if (c == '\r') esc = "\\r";
        else if (c == '\t') esc = "\\t";
        else if (c < 0x20) {
            snprintf(tmp, sizeof(tmp), "\\u%04x", c);
            esc = tmp;
        }
        size_t need = esc ? strlen(esc) : 1;
        if (*len + need + 16 > *cap) {
            *cap = (*cap + need + 256) * 2;
            char* nb = (char*)realloc(*buf, *cap);
            if (!nb) return;
            *buf = nb;
        }
        if (esc) {
            memcpy(*buf + *len, esc, need);
            *len += need;
        } else {
            (*buf)[(*len)++] = (char)c;
        }
        (*buf)[*len] = '\0';
    }
}

VIE_API int vie_verify_sha1_batch(
    const char* manifest_tsv_path,
    int thread_count,
    int* out_total,
    int* out_ok,
    int* out_failed,
    char** out_mismatches_json
) {
    if (!manifest_tsv_path) return -1;
    FILE* fp = open_utf8_rb(manifest_tsv_path);
    if (!fp) return -2;

    int cap = 64;
    int count = 0;
    VerifyItem* items = (VerifyItem*)malloc((size_t)cap * sizeof(VerifyItem));
    if (!items) {
        fclose(fp);
        return -3;
    }

    char line[4096];
    while (fgets(line, sizeof(line), fp)) {
        size_t L = strlen(line);
        while (L > 0 && (line[L - 1] == '\n' || line[L - 1] == '\r')) {
            line[--L] = '\0';
        }
        if (L == 0) continue;
        char* tab = strchr(line, '\t');
        if (!tab) continue;
        *tab = '\0';
        const char* exp = line;
        const char* path = tab + 1;
        if (strlen(exp) != 40 || path[0] == '\0') continue;

        if (count >= cap) {
            cap *= 2;
            VerifyItem* ni = (VerifyItem*)realloc(items, (size_t)cap * sizeof(VerifyItem));
            if (!ni) break;
            items = ni;
        }
        memcpy(items[count].expected, exp, 41);
        lowercase_str(items[count].expected);
        items[count].path = strdup(path);
        items[count].matched = 0;
        count++;
    }
    fclose(fp);

    if (thread_count < 1) thread_count = 4;
    if (thread_count > 16) thread_count = 16;
    if (count < thread_count) thread_count = count > 0 ? count : 1;

    VerifyPool pool;
    pool.items = items;
    pool.count = count;
    pool.next_index = 0;

    if (count > 0 && thread_count > 1) {
#if defined(_WIN32)
        HANDLE threads[16];
        int spawned = 0;
        for (int i = 0; i < thread_count; i++) {
            uintptr_t h = _beginthreadex(NULL, 0, win_worker_proc, &pool, 0, NULL);
            if (h != 0) threads[spawned++] = (HANDLE)h;
        }
        for (int i = 0; i < spawned; i++) {
            WaitForSingleObject(threads[i], INFINITE);
            CloseHandle(threads[i]);
        }
        if (spawned == 0) {
            run_verify_worker(&pool);
        }
#else
        pthread_t threads[16];
        int spawned = 0;
        for (int i = 0; i < thread_count; i++) {
            if (pthread_create(&threads[spawned], NULL, posix_worker_proc, &pool) == 0) {
                spawned++;
            }
        }
        for (int i = 0; i < spawned; i++) {
            pthread_join(threads[i], NULL);
        }
        if (spawned == 0) {
            run_verify_worker(&pool);
        }
#endif
    } else if (count > 0) {
        run_verify_worker(&pool);
    }

    int ok_cnt = 0;
    int fail_cnt = 0;
    size_t jcap = 256;
    size_t jlen = 1;
    char* jbuf = NULL;
    if (out_mismatches_json) {
        jbuf = (char*)malloc(jcap);
        if (jbuf) {
            jbuf[0] = '[';
            jbuf[1] = '\0';
        }
    }

    for (int i = 0; i < count; i++) {
        if (items[i].matched) {
            ok_cnt++;
        } else {
            fail_cnt++;
            if (jbuf) {
                if (fail_cnt > 1) {
                    append_json_escaped(&jbuf, &jlen, &jcap, ",");
                }
                if (jlen + 2 >= jcap) {
                    jcap *= 2;
                    char* nb = (char*)realloc(jbuf, jcap);
                    if (nb) jbuf = nb;
                }
                jbuf[jlen++] = '"';
                jbuf[jlen] = '\0';
                append_json_escaped(&jbuf, &jlen, &jcap, items[i].path);
                if (jlen + 2 >= jcap) {
                    jcap *= 2;
                    char* nb = (char*)realloc(jbuf, jcap);
                    if (nb) jbuf = nb;
                }
                jbuf[jlen++] = '"';
                jbuf[jlen] = '\0';
            }
        }
        free(items[i].path);
    }
    free(items);

    if (jbuf) {
        jbuf[jlen++] = ']';
        jbuf[jlen] = '\0';
        *out_mismatches_json = jbuf;
    }

    if (out_total) *out_total = count;
    if (out_ok) *out_ok = ok_cnt;
    if (out_failed) *out_failed = fail_cnt;
    return 0;
}
