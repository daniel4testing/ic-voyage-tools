; Barnacle installer hooks (Tauri NSIS).
;
; 1.6.0 renamed the app from "IC Voyage Tools" to "Barnacle". Windows keys an install by its name,
; so the first Barnacle install lands in a new folder with a new Apps entry. This removes the old
; "IC Voyage Tools" copy afterwards: its files, Start menu and desktop shortcuts, and its entry in
; Settings > Apps. It never passes /DELETEAPPDATA, so settings and blocklists, which are kept under
; the app's unchanged ID (com.imperialcoalition.voyagetools), stay where they are.

!define OLD_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\IC Voyage Tools"

!macro NSIS_HOOK_POSTINSTALL
  ReadRegStr $R1 HKCU "${OLD_UNINSTKEY}" "InstallLocation"
  ; The installer stores the folder in quotes: take them off.
  StrCpy $R2 $R1 1
  ${If} $R2 == '"'
    StrCpy $R1 $R1 "" 1
    StrCpy $R1 $R1 -1
  ${EndIf}
  ${If} $R1 != ""
  ${AndIf} $R1 != $INSTDIR
  ${AndIf} ${FileExists} "$R1\uninstall.exe"
    ; /S: silent. _?= runs the old uninstaller in place and waits for it to finish.
    ExecWait '"$R1\uninstall.exe" /S _?=$R1'
    ; With _?= the uninstaller can't delete itself: tidy up what's left.
    Delete "$R1\uninstall.exe"
    RMDir "$R1"
  ${EndIf}
  ; 2.0: "Open Barnacle" on an invite's page (barnacle.here/join) opens barnacle://join#...
  WriteRegStr HKCU "Software\Classes\barnacle" "" "URL:Barnacle"
  WriteRegStr HKCU "Software\Classes\barnacle" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\barnacle\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\barnacle\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Not while it's only being updated, and not when it's another copy's by now
  ReadRegStr $R1 HKCU "Software\Classes\barnacle\shell\open\command" ""
  ${If} $UpdateMode <> 1
  ${AndIf} $R1 == '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    DeleteRegKey HKCU "Software\Classes\barnacle"
  ${EndIf}
!macroend
