/** Plattformen, für die Installationsdateien im Dashboard bereitgestellt werden (client- und serverseitig nutzbar). */
export const APP_PLATFORMS = {
  android: { label: "Android", ext: ".apk", fileLabel: "Android-Paket (APK)", mime: "application/vnd.android.package-archive" },
  windows: { label: "Windows", ext: ".exe", fileLabel: "Windows-Installer (EXE)", mime: "application/vnd.microsoft.portable-executable" },
  macos: { label: "macOS", ext: ".dmg", fileLabel: "macOS-Disk-Image (DMG)", mime: "application/x-apple-diskimage" },
  linux: { label: "Linux", ext: ".AppImage", fileLabel: "Linux-AppImage", mime: "application/octet-stream" },
} as const;

export type AppPlatform = keyof typeof APP_PLATFORMS;

export type AppRelease = {
  platform: AppPlatform;
  storedName: string;
  filename: string;
  version: string;
  size: number;
  sha256: string;
  uploadedAt: string;
  uploadedBy: string;
};
