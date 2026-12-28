# Vie Launcher Mobile — ProGuard / R8 rules

# Preserve JNI bridge class and native methods registered via RegisterNatives
-keep class com.vieclient.launcher.nativebridge.VieBoostNative {
    *;
}
-keepclasseswithmembernames class * {
    native <methods>;
}

# Preserve kotlinx.serialization models & serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt

-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}

-keep,includedescriptorclasses class com.vieclient.launcher.data.**$$serializer { *; }
-keepclassmembers class com.vieclient.launcher.data.** {
    *** Companion;
}
-keepclasseswithmembers class com.vieclient.launcher.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep class com.vieclient.launcher.data.** { *; }
