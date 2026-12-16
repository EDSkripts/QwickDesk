; Maavim Team – Installer-Ergänzungen (electron-builder NSIS)
; Fragt nach dem Autostart und legt denselben Eintrag an, den die App selbst verwaltet
; (HKCU\Software\Microsoft\Windows\CurrentVersion\Run, Wert „Maavim Team“, Start im Hintergrund).

!macro customInstall
  ${ifNot} ${isUpdated}
    MessageBox MB_YESNO|MB_ICONQUESTION "Soll Maavim Team beim Windows-Start automatisch (im Hintergrund) starten?$\r$\n$\r$\nDas kannst du später jederzeit in der App ändern." /SD IDNO IDNO maavim_no_autostart
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Maavim Team" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --hidden'
    maavim_no_autostart:
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Maavim Team"
  ${endIf}
!macroend
