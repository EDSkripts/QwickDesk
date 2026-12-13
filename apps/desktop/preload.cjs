/**
 * Preload: stellt dem Dashboard bewusst KEINE Node-/System-Funktionen bereit.
 * Nur eine unveränderliche Kennung, damit die Weboberfläche erkennt, dass sie in der Desktop-App läuft.
 */
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("nexoraApp", Object.freeze({ platform: "desktop", os: process.platform }));
