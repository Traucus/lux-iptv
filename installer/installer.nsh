; Electron's sandbox cannot start when the app folder has entries for some
; AppContainer packages but none for ALL APPLICATION PACKAGES (S-1-15-2-1).
; That happens under AppData\Local\Programs on some PCs. This grants that group
; read and execute on the app folder only, which Program Files has by default.
; It gives no write access and does not touch user data.

!include "FileFunc.nsh"

!macro customInstall
  ; The grant is recursive: apply it only to a folder named like the app, so a
  ; folder with another name passed with /D= keeps its permissions. An existing
  ; folder with the app's name would still receive it.
  ${GetFileName} "$INSTDIR" $R0
  ${If} $R0 == "${APP_FILENAME}"
    nsExec::ExecToLog '"$SYSDIR\icacls.exe" "$INSTDIR" /grant *S-1-15-2-1:(OI)(CI)(RX) /T /Q'
    Pop $R1
    ${If} $R1 != 0
      DetailPrint "icacls failed with code $R1"
      MessageBox MB_OK|MB_ICONEXCLAMATION "Lux IPTV was installed, but a Windows permission could not be set (icacls code $R1). The app may fail to start." /SD IDOK
    ${EndIf}
  ${Else}
    DetailPrint "Permissions left unchanged: unexpected install folder $INSTDIR"
    MessageBox MB_OK|MB_ICONEXCLAMATION "Lux IPTV was installed in an unexpected folder, so Windows permissions were not changed. The app may fail to start." /SD IDOK
  ${EndIf}
!macroend
