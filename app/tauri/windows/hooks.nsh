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

; The app was named church-hub up to v0.1.109, then Church Hub. Tauri's
; installer keys an installation by that name: its folder
; (%LOCALAPPDATA%\<name>), the HKCU\Software\<publisher>\<name> key that
; remembers the folder, the Add/Remove Programs entry and the shortcuts. So
; the first Church Hub installer, run by the updater of a church-hub install,
; would find no installation and put a second copy in a new folder. These
; steps make it update the church-hub one in place instead. The guard keeps
; them out if the product is ever named church-hub again.
!define CH_FORMER_NAME "church-hub"
!define CH_FORMER_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${CH_FORMER_NAME}"

; Leaves in RESULT the folder of the church-hub install, or "" if none is there.
!macro CH_FORMER_INSTALL_DIR RESULT
  ReadRegStr ${RESULT} SHCTX "Software\${MANUFACTURER}\${CH_FORMER_NAME}" ""
  ${IfNot} ${FileExists} "${RESULT}\${MAINBINARYNAME}.exe"
    StrCpy ${RESULT} ""
  ${EndIf}
!macroend

; Installs into the church-hub install's folder. Tauri has already created
; and entered the folder it chose (SetOutPath): leave it, and remove it if
; it is still empty.
!macro CH_ADOPT_FORMER_INSTALL
  !if "${PRODUCTNAME}" != "${CH_FORMER_NAME}"
    !insertmacro CH_FORMER_INSTALL_DIR $R0
    ${If} $R0 != ""
    ${AndIf} $R0 != $INSTDIR
      DetailPrint "Updating the church-hub install in $R0"
      SetOutPath $R0
      RMDir $INSTDIR
      StrCpy $INSTDIR $R0
    ${EndIf}
  !endif
!macroend

; Renames the church-hub shortcut in DIR after the product, unless Tauri has
; just made that one.
!macro CH_RENAME_SHORTCUT DIR
  ${If} ${FileExists} "${DIR}\${CH_FORMER_NAME}.lnk"
    ${If} ${FileExists} "${DIR}\${PRODUCTNAME}.lnk"
      Delete "${DIR}\${CH_FORMER_NAME}.lnk"
    ${Else}
      Rename "${DIR}\${CH_FORMER_NAME}.lnk" "${DIR}\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
!macroend

; Once this install has taken over the church-hub folder: drops the
; church-hub entry from Add/Remove Programs and its remembered folder (the
; new name's are written by now), and renames its Start menu and desktop
; shortcuts.
!macro CH_RETIRE_FORMER_INSTALL
  !if "${PRODUCTNAME}" != "${CH_FORMER_NAME}"
    ReadRegStr $R0 SHCTX "Software\${MANUFACTURER}\${CH_FORMER_NAME}" ""
    ${If} $R0 == $INSTDIR
      DeleteRegKey SHCTX "${CH_FORMER_UNINSTKEY}"
      DeleteRegKey SHCTX "Software\${MANUFACTURER}\${CH_FORMER_NAME}"
      !insertmacro CH_RENAME_SHORTCUT "$SMPROGRAMS"
      !insertmacro CH_RENAME_SHORTCUT "$DESKTOP"
    ${EndIf}
  !endif
!macroend

; Post-install hook - register file associations with custom icons
!macro NSIS_HOOK_POSTINSTALL
  ; Register .opensong files
  !insertmacro CH_APP_ASSOCIATE "opensong" "ChurchHub.OpenSong" "Church Hub Song" \
    "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with Church Hub" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  ; Register .churchprogram files
  !insertmacro CH_APP_ASSOCIATE "churchprogram" "ChurchHub.Program" "Church Hub Schedule" \
    "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with Church Hub" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  ; Register .chsongs files (Church Hub song collections)
  !insertmacro CH_APP_ASSOCIATE "chsongs" "ChurchHub.Songs" "Church Hub Songs" \
    "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with Church Hub" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  ; Register .pptx files (as secondary handler - won't override PowerPoint)
  !insertmacro CH_APP_ASSOCIATE "pptx" "ChurchHub.PowerPoint" "PowerPoint Presentation" \
    "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Import to Church Hub" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  ; Notify shell of changes
  !insertmacro CH_UPDATEFILEASSOC

  !insertmacro CH_RETIRE_FORMER_INSTALL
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

  ; The autostart entry keeps the name church-hub (autostart_plugin in
  ; src/lib.rs), and Tauri's uninstaller removes only the product's.
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${CH_FORMER_NAME}"
  ${EndIf}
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

; Pre-install hook - first moves the install into a church-hub install's
; folder (see CH_ADOPT_FORMER_INSTALL), then makes sure the sidecar and the
; stream's FFmpeg are gone before files are replaced. The app stops them
; before handing over to the installer; this covers ones that outlived the
; app anyway. Tauri's own check only looks for church-hub.exe, and a locked
; .exe would be skipped silently by the installer, leaving a new app next to
; an old sidecar or FFmpeg.
!macro NSIS_HOOK_PREINSTALL
  !insertmacro CH_ADOPT_FORMER_INSTALL
  !insertmacro CH_STOP_PROCESS "church-hub-sidecar.exe"
  !insertmacro CH_STOP_PROCESS "church-hub-ffmpeg.exe"
!macroend
