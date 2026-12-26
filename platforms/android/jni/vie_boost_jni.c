#include <jni.h>
#include <stdint.h>
#include <stdio.h>
#include "vie_boost.h"

/*
 * Android NDK (API 24+, arm64-v8a, 16KB page-aligned) JNI bridge for Vie Launcher Mobile.
 * Uses RegisterNatives inside JNI_OnLoad so only JNI_OnLoad is exported.
 */
static jstring jni_probe_hardware_json(JNIEnv* env, jclass clazz) {
    (void)clazz;
    VieHardwareInfo hw;
    if (vie_probe_hardware(&hw) != 0) {
        return (*env)->NewStringUTF(env, "{\"ok\":false}");
    }
    char buf[512];
    snprintf(
        buf, sizeof(buf),
        "{\"ok\":true,\"logicalCores\":%d,\"physicalCores\":%d,\"totalRamMb\":%llu,\"availRamMb\":%llu,\"osName\":\"Android\",\"arch\":\"arm64-v8a\"}",
        hw.logical_cores,
        hw.physical_cores,
        (unsigned long long)hw.total_ram_mb,
        (unsigned long long)hw.avail_ram_mb
    );
    return (*env)->NewStringUTF(env, buf);
}

static jstring jni_sha1_file(JNIEnv* env, jclass clazz, jstring jpath) {
    (void)clazz;
    if (!jpath) return NULL;
    const char* path = (*env)->GetStringUTFChars(env, jpath, NULL);
    if (!path) return NULL;
    char hex[41];
    int rc = vie_sha1_file(path, hex);
    (*env)->ReleaseStringUTFChars(env, jpath, path);
    if (rc != 0) return NULL;
    return (*env)->NewStringUTF(env, hex);
}

static const JNINativeMethod kMethods[] = {
    { "nativeProbeHardwareJson", "()Ljava/lang/String;", (void*)jni_probe_hardware_json },
    { "nativeSha1File", "(Ljava/lang/String;)Ljava/lang/String;", (void*)jni_sha1_file },
};

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void* reserved) {
    (void)reserved;
    JNIEnv* env = NULL;
    if ((*vm)->GetEnv(vm, (void**)&env, JNI_VERSION_1_6) != JNI_OK || !env) {
        return JNI_ERR;
    }
    jclass cls = (*env)->FindClass(env, "com/vieclient/launcher/nativebridge/VieBoostNative");
    if (!cls) return JNI_ERR;
    jint rc = (*env)->RegisterNatives(env, cls, kMethods, (jint)(sizeof(kMethods) / sizeof(kMethods[0])));
    (*env)->DeleteLocalRef(env, cls);
    return (rc == JNI_OK) ? JNI_VERSION_1_6 : JNI_ERR;
}
