; QwickDesk – Installer-Ergänzungen (electron-builder NSIS)
; Fragt nach dem Autostart und legt denselben Eintrag an, den die App selbst verwaltet
; (HKCU\Software\Microsoft\Windows\CurrentVersion\Run, Wert „QwickDesk“, Start im Hintergrund).

!macro customInstall
  ${ifNot} ${isUpdated}
    MessageBox MB_YESNO|MB_ICONQUESTION "Soll QwickDesk beim Windows-Start automatisch (im Hintergrund) starten?$\r$\n$\r$\nDas kannst du später jederzeit in der App ändern." /SD IDNO IDNO qd_no_autostart
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QwickDesk" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hidden'
    qd_no_autostart:
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QwickDesk"
  ${endIf}
!macroend
