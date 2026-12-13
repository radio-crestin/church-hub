; Church Hub NSIS Installer Hooks
; File association helper macros (from electron-builder/Saivert)
; Prefixed with CH_ to avoid conflicts with Tauri's built-in macros

; CH_APP_ASSOCIATE macro - registers file extension with icon
!macro CH_APP_ASSOCIATE EXT FILECLASS DESCRIPTION ICON COMMANDTEXT COMMAND
  WriteRegStr SHELL_CONTEXT "Software\Classes\.${EXT}" "" "${FILECLASS}"
  WriteRegNone SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${FILECLASS}"

  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}" "" `${DESCRIPTION}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\DefaultIcon" "" `${ICON}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell" "" "open"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open" "" `${COMMANDTEXT}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open\command" "" `${COMMAND}`
!macroend

; CH_APP_UNASSOCIATE macro - removes file extension registration
!macro CH_APP_UNASSOCIATE EXT FILECLASS
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${FILECLASS}"
  DeleteRegKey SHELL_CONTEXT `Software\Classes\${FILECLASS}`
!macroend

; Shell notification defines (check if already defined)
!ifndef SHCNE_ASSOCCHANGED
!define SHCNE_ASSOCCHANGED 0x08000000
!endif
!ifndef SHCNF_FLUSH
!define SHCNF_FLUSH        0x1000
!endif

!macro CH_UPDATEFILEASSOC
  System::Call "shell32::SHChangeNotify(i,i,i,i) (${SHCNE_ASSOCCHANGED}, ${SHCNF_FLUSH}, 0, 0)"
!macroend

; Post-install hook - register file associations with custom icons
!macro NSIS_HOOK_POSTINSTALL
  ; Register .opensong files
  !insertmacro CH_APP_ASSOCIATE "opensong" "ChurchHub.OpenSong" "Church Hub Song" \
    "$INSTDIR\church-hub.exe,0" "Open with Church Hub" "$INSTDIR\church-hub.exe $\"%1$\""

  ; Register .churchprogram files
  !insertmacro CH_APP_ASSOCIATE "churchprogram" "ChurchHub.Program" "Church Hub Schedule" \
    "$INSTDIR\church-hub.exe,0" "Open with Church Hub" "$INSTDIR\church-hub.exe $\"%1$\""

  ; Register .chsongs files (Church Hub song collections)
  !insertmacro CH_APP_ASSOCIATE "chsongs" "ChurchHub.Songs" "Church Hub Songs" \
    "$INSTDIR\church-hub.exe,0" "Open with Church Hub" "$INSTDIR\church-hub.exe $\"%1$\""

  ; Register .pptx files (as secondary handler - won't override PowerPoint)
  !insertmacro CH_APP_ASSOCIATE "pptx" "ChurchHub.PowerPoint" "PowerPoint Presentation" \
    "$INSTDIR\church-hub.exe,0" "Import to Church Hub" "$INSTDIR\church-hub.exe $\"%1$\""

  ; Notify shell of changes
  !insertmacro CH_UPDATEFILEASSOC
!macroend

; Post-uninstall hook - remove file associations
!macro NSIS_HOOK_POSTUNINSTALL
  ; Unregister .opensong files
  !insertmacro CH_APP_UNASSOCIATE "opensong" "ChurchHub.OpenSong"

  ; Unregister .churchprogram files
  !insertmacro CH_APP_UNASSOCIATE "churchprogram" "ChurchHub.Program"

  ; Unregister .chsongs files
  !insertmacro CH_APP_UNASSOCIATE "chsongs" "ChurchHub.Songs"

  ; Unregister .pptx files
  !insertmacro CH_APP_UNASSOCIATE "pptx" "ChurchHub.PowerPoint"

  ; Notify shell of changes
  !insertmacro CH_UPDATEFILEASSOC
!macroend

; Stops a process of the app by its .exe name, if it runs.
; Same per-user / per-machine split as Tauri's own CheckIfAppIsRunning.
!macro CH_STOP_PROCESS EXE
  !if "${INSTALLMODE}" == "currentUser"
    nsis_tauri_utils::FindProcessCurrentUser "${EXE}"
  !else
    nsis_tauri_utils::FindProcess "${EXE}"
  !endif
  Pop $R0
  ${If} $R0 = 0
    DetailPrint "Stopping ${EXE}"
    !if "${INSTALLMODE}" == "currentUser"
      nsis_tauri_utils::KillProcessCurrentUser "${EXE}"
    !else
      nsis_tauri_utils::KillProcess "${EXE}"
    !endif
    Pop $R0
    Sleep 500
  ${EndIf}
!macroend

; Pre-install hook - make sure the sidecar and the stream's FFmpeg are gone
; before files are replaced. The app stops them before handing over to the
; installer; this covers ones that outlived the app anyway. Tauri's own check
; only looks for church-hub.exe, and a locked .exe would be skipped silently
; by the installer, leaving a new app next to an old sidecar or FFmpeg.
!macro NSIS_HOOK_PREINSTALL
  !insertmacro CH_STOP_PROCESS "church-hub-sidecar.exe"
  !insertmacro CH_STOP_PROCESS "church-hub-ffmpeg.exe"
!macroend
