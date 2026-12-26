/** Plattformen, für die Installationsdateien im Dashboard bereitgestellt werden (client- und serverseitig nutzbar). */
import { t } from "@/lib/i18n";
export const APP_PLATFORMS = {
  android: { wip: true, label: "Android", ext: ".apk", get fileLabel() { return t("Android-Paket (APK)"); }, mime: "application/vnd.android.package-archive" },
  windows: { wip: true, label: "Windows", ext: ".exe", get fileLabel() { return t("Windows-Installer (EXE)"); }, mime: "application/vnd.microsoft.portable-executable" },
  macos: { wip: true, label: "macOS", ext: ".dmg", fileLabel: "macOS-Disk-Image (DMG)", mime: "application/x-apple-diskimage" },
  linux: { wip: true, label: "Linux", ext: ".AppImage", fileLabel: "Linux-AppImage", mime: "application/octet-stream" },
} as const;

export type AppPlatform = keyof typeof APP_PLATFORMS;

/** Noch in Arbeit: weder Download noch Upload möglich, im Dashboard als „In Arbeit“ angezeigt. */
export const isWipPlatform = (p: AppPlatform) => APP_PLATFORMS[p].wip;
/** Die iPhone/iPad-Variante (Home-Bildschirm) ist ebenfalls noch in Arbeit. */
export const IOS_WIP = true;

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
