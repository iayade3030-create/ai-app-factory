# NEXORA Android starter

A minimal native Android starter project used to validate the APK build pipeline.

## Build locally

Requirements: JDK 17, Android SDK Platform 35, and Gradle 8.9 or compatible.

From this directory:

```bash
gradle assembleDebug
```

The debug APK is written to:

`app/build/outputs/apk/debug/app-debug.apk`

This is a starter application, not an AI-generated app yet. Do not distribute the debug APK as a production release. A later milestone will convert validated project specifications into app source files and add signed release builds.
