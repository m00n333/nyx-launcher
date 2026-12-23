!include LogicLib.nsh

!ifdef MAINBINARYNAME
  !define NYX_MAIN_EXE "${MAINBINARYNAME}.exe"
!else
  !define NYX_MAIN_EXE "nyx-launcher.exe"
!endif

!define NYX_ASIDE ".nyx-old"
!define NYX_STAGED ".nyx-setup"

Var NyxAttempt
Var NyxProbe
Var NyxAside
Var NyxExitCode
Var NyxGameRoot
Var NyxIndex
Var NyxName
Var NyxPrefix
Var NyxLen
Var NyxWipe
Var NyxFind
Var NyxEntry
Var NyxWv2
Var NyxWv2Find
Var NyxWv2Entry

; NSIS aborts the install with "Error opening file for writing" whenever the
; target is still held: the app running from the tray, an elevated instance the
; per-user installer may not terminate, a virus scanner reading the previous
; build, or a read-only attribute left by one of them. Retrying opens the same
; handle and fails again, so the file is freed here instead: attributes cleared,
; the app asked to quit, then forced, and as a last resort the locked file is
; renamed aside — Windows allows renaming a running image — and removed on the
; next reboot. The installer writes a fresh binary either way.
!macro NyxFreeFile _file
  ${If} ${FileExists} "${_file}"
    SetFileAttributes "${_file}" NORMAL
    StrCpy $NyxAttempt 0
    ${Do}
      ClearErrors
      FileOpen $NyxProbe "${_file}" a
      ${IfNot} ${Errors}
        FileClose $NyxProbe
        ${Break}
      ${EndIf}
      ${If} $NyxAttempt == 0
        nsExec::Exec 'taskkill /IM "${NYX_MAIN_EXE}"'
        Pop $NyxExitCode
      ${ElseIf} $NyxAttempt == 2
        nsExec::Exec 'taskkill /F /IM "${NYX_MAIN_EXE}"'
        Pop $NyxExitCode
      ${ElseIf} $NyxAttempt == 4
        StrCpy $NyxAside "${_file}${NYX_ASIDE}"
        Delete "$NyxAside"
        ClearErrors
        Rename "${_file}" "$NyxAside"
        ${IfNot} ${Errors}
          Delete /REBOOTOK "$NyxAside"
          ${Break}
        ${EndIf}
      ${ElseIf} $NyxAttempt == 5
        StrCpy $NyxAside "${_file}${NYX_ASIDE}2"
        Delete "$NyxAside"
        ClearErrors
        Rename "${_file}" "$NyxAside"
        ${IfNot} ${Errors}
          Delete /REBOOTOK "$NyxAside"
        ${EndIf}
        ${Break}
      ${EndIf}
      Sleep 600
      IntOp $NyxAttempt $NyxAttempt + 1
    ${Loop}
  ${EndIf}
!macroend

!macro NyxFreeInstallDir
  !insertmacro NyxFreeFile "$INSTDIR\${NYX_MAIN_EXE}"
  !insertmacro NyxFreeFile "$INSTDIR\WebView2Loader.dll"
  !insertmacro NyxFreeFile "$INSTDIR\uninstall.exe"
!macroend

; WebView2 Runtime. Tauri's own section (webviewInstallMode) looked at one registry
; value only and aborted the WHOLE install when it could not download or run
; Microsoft's installer: players with a working runtime whose registration was
; trimmed (Edge removal scripts, «lite» Windows builds, cleaners) got «Failed to
; install WebView2» and no launcher at all. It is off (tauri.conf.json: skip) and
; done here: any registration naming a real version counts, files on disk save a
; failed repair from a false alarm, and a failure never stops the install. A
; launcher that then cannot open its window says so itself (engine/core/crash.rs).
!define NYX_WV2_GUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define NYX_WV2_CLIENT "Microsoft\EdgeUpdate\Clients\${NYX_WV2_GUID}"
!define NYX_WV2_URL "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
!define NYX_WV2_PAGE "https://developer.microsoft.com/microsoft-edge/webview2/"

; A version in the registration; «0.0.0.0» is what Microsoft writes for «not installed».
!macro NyxWv2Version _root _key
  ${If} $NyxWv2 == ""
  ${OrIf} $NyxWv2 == "0.0.0.0"
    ReadRegStr $NyxWv2 ${_root} "${_key}" "pv"
  ${EndIf}
!macroend

; $NyxWv2Entry = "1" when msedgewebview2.exe is in a version folder under _dir.
!macro NyxWv2Files _dir
  ${If} $NyxWv2Entry != "1"
    ClearErrors
    FindFirst $NyxWv2Find $NyxWv2 "${_dir}\*"
    ${DoUntil} ${Errors}
      ${If} $NyxWv2 != "."
      ${AndIf} $NyxWv2 != ".."
      ${AndIf} ${FileExists} "${_dir}\$NyxWv2\msedgewebview2.exe"
        StrCpy $NyxWv2Entry "1"
        ${Break}
      ${EndIf}
      ClearErrors
      FindNext $NyxWv2Find $NyxWv2
    ${Loop}
    FindClose $NyxWv2Find
  ${EndIf}
!macroend

!macro NyxEnsureWebView2
  ${If} $UpdateMode <> 1
    StrCpy $NyxWv2 ""
    !insertmacro NyxWv2Version HKLM "SOFTWARE\WOW6432Node\${NYX_WV2_CLIENT}"
    !insertmacro NyxWv2Version HKLM "SOFTWARE\${NYX_WV2_CLIENT}"
    !insertmacro NyxWv2Version HKCU "SOFTWARE\${NYX_WV2_CLIENT}"
    ${If} $NyxWv2 == ""
    ${OrIf} $NyxWv2 == "0.0.0.0"
      DetailPrint "WebView2 Runtime is not registered, installing it"
      InitPluginsDir
      Delete "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe"
      ; urlmon speaks HTTPS and follows the system proxy; NSISdl is the fallback.
      System::Call 'urlmon::URLDownloadToFileW(p 0, w "${NYX_WV2_URL}", w "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe", i 0, p 0) i .s'
      Pop $NyxExitCode
      ${IfNot} ${FileExists} "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe"
        NSISdl::download "${NYX_WV2_URL}" "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe"
        Pop $NyxExitCode
      ${EndIf}
      StrCpy $NyxExitCode "1"
      ${If} ${FileExists} "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe"
        ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $NyxExitCode
      ${EndIf}
      ${If} $NyxExitCode = 0
        DetailPrint "WebView2 Runtime installed"
      ${Else}
        DetailPrint "WebView2 Runtime was not installed (code $NyxExitCode), the launcher install goes on"
        StrCpy $NyxWv2Entry ""
        !insertmacro NyxWv2Files "$PROGRAMFILES32\Microsoft\EdgeWebView\Application"
        !insertmacro NyxWv2Files "$PROGRAMFILES64\Microsoft\EdgeWebView\Application"
        !insertmacro NyxWv2Files "$LOCALAPPDATA\Microsoft\EdgeWebView\Application"
        ; The runtime is on disk: the repair failed, the launcher will most likely open anyway.
        ${If} $NyxWv2Entry != "1"
        ${AndIfNot} ${Silent}
        ${AndIf} $PassiveMode <> 1
          ${If} $LANGUAGE = 1049
            MessageBox MB_YESNO|MB_ICONEXCLAMATION "Не удалось установить компонент Microsoft WebView2 — без него окно лаунчера не откроется. Установка лаунчера продолжится.$\n$\nОткрыть страницу WebView2, чтобы поставить его вручную?" IDNO nyx_wv2_done
          ${Else}
            MessageBox MB_YESNO|MB_ICONEXCLAMATION "Microsoft WebView2 could not be installed, and the launcher window will not open without it. The launcher install goes on.$\n$\nOpen the WebView2 page to install it by hand?" IDNO nyx_wv2_done
          ${EndIf}
          ExecShell "open" "${NYX_WV2_PAGE}"
          nyx_wv2_done:
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

; Tauri's own File instruction opens the installed exe for writing first and fills it
; only after the whole archive is unpacked: for 6 seconds on a fast machine, much longer
; on an HDD, the launcher on disk is a 0-byte file. Updates go in when the player quits,
; often right before the PC is turned off, and an installer killed in that window leaves
; an exe Windows refuses to start («Невозможно запустить это приложение на вашем ПК»,
; reports of 10.10-24.11.2026). So the new exe is written under another name while the
; old one stays whole, is flushed to disk, and takes the name in one rename. The same
; source named twice costs no size: NSIS stores equal data once.
!macro NyxStageMainExe
  !ifdef MAINBINARYSRCPATH
    SetOverwrite try
    ClearErrors
    File "/oname=${NYX_MAIN_EXE}${NYX_STAGED}" "${MAINBINARYSRCPATH}"
    ${If} ${Errors}
      ; Another installer holds the file. The installed launcher works: an update leaves it alone.
      ${If} $UpdateMode = 1
      ${AndIf} ${FileExists} "$INSTDIR\${NYX_MAIN_EXE}"
        SetErrorLevel 2
        Quit
      ${EndIf}
    ${Else}
      System::Call 'kernel32::CreateFileW(w "$INSTDIR\${NYX_MAIN_EXE}${NYX_STAGED}", i 0x40000000, i 7, p 0, i 3, i 0x80, p 0) p .s'
      Pop $NyxProbe
      ${If} $NyxProbe <> -1
        System::Call 'kernel32::FlushFileBuffers(p $NyxProbe)'
        System::Call 'kernel32::CloseHandle(p $NyxProbe)'
      ${EndIf}
    ${EndIf}
  !endif
!macroend

; 9 = MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH. A scanner may still be reading
; the fresh file, hence the retries. The file keeps the time stamp of the packed exe, so
; «ifdiff» makes Tauri's own File skip it; if the rename never worked, the stamps differ
; and File writes the exe the old way.
!macro NyxPlaceMainExe
  !ifdef MAINBINARYSRCPATH
    ${If} ${FileExists} "$INSTDIR\${NYX_MAIN_EXE}${NYX_STAGED}"
      StrCpy $NyxAttempt 0
      ${Do}
        System::Call 'kernel32::MoveFileExW(w "$INSTDIR\${NYX_MAIN_EXE}${NYX_STAGED}", w "$INSTDIR\${NYX_MAIN_EXE}", i 9) i .s'
        Pop $NyxExitCode
        ${If} $NyxExitCode <> 0
          ${Break}
        ${EndIf}
        IntOp $NyxAttempt $NyxAttempt + 1
        ${If} $NyxAttempt >= 10
          ${Break}
        ${EndIf}
        Sleep 500
      ${Loop}
    ${EndIf}
    SetOverwrite ifdiff
  !endif
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro NyxStageMainExe
  !insertmacro NyxFreeInstallDir
  !insertmacro NyxPlaceMainExe
  !insertmacro NyxEnsureWebView2
!macroend

!macro NSIS_HOOK_POSTINSTALL
  Delete /REBOOTOK "$INSTDIR\*${NYX_ASIDE}*"
  Delete "$INSTDIR\${NYX_MAIN_EXE}${NYX_STAGED}"
!macroend

; The game folder the player picked lives in game-root.txt inside the app data
; (the legacy data folder name is kept for existing installs), read before the
; uninstall removes anything.
!macro NyxReadGameRoot
  SetShellVarContext current
  StrCpy $NyxGameRoot ""
  ClearErrors
  FileOpen $NyxProbe "$APPDATA\net.millida.launcher\game-root.txt" r
  ${IfNot} ${Errors}
    FileRead $NyxProbe $NyxGameRoot
    FileClose $NyxProbe
  ${EndIf}
  ; Trim the line break.
  ${Do}
    StrCpy $NyxName $NyxGameRoot 1 -1
    ${If} $NyxName == "$\r"
    ${OrIf} $NyxName == "$\n"
      StrCpy $NyxGameRoot $NyxGameRoot -1
    ${Else}
      ${Break}
    ${EndIf}
  ${Loop}
!macroend

; Graphics card choices the launcher wrote for its own java (engine/game/gpu.rs) are
; values named by the java path under UserGpuPreferences: remove the ones under
; _prefix only. Deleting shifts the index, so it only moves on a kept value.
!macro NyxDropGpuPrefs _prefix
  StrCpy $NyxPrefix "${_prefix}"
  StrLen $NyxLen $NyxPrefix
  ${If} $NyxLen > 3
    StrCpy $NyxIndex 0
    ${Do}
      ClearErrors
      EnumRegValue $NyxName HKCU "Software\Microsoft\DirectX\UserGpuPreferences" $NyxIndex
      ${If} ${Errors}
      ${OrIf} $NyxName == ""
        ${Break}
      ${EndIf}
      StrCpy $NyxProbe $NyxName $NyxLen
      ${If} $NyxProbe == $NyxPrefix
        DeleteRegValue HKCU "Software\Microsoft\DirectX\UserGpuPreferences" $NyxName
      ${Else}
        IntOp $NyxIndex $NyxIndex + 1
      ${EndIf}
    ${Loop}
  ${EndIf}
!macroend

; Empties _dir except the entries named _keep1/_keep2/_keep3 («-» keeps nothing more).
!macro NyxWipeDirExcept _dir _keep1 _keep2 _keep3
  ClearErrors
  FindFirst $NyxFind $NyxEntry "${_dir}\*"
  ${DoUntil} ${Errors}
    ${If} $NyxEntry != "."
    ${AndIf} $NyxEntry != ".."
    ${AndIf} $NyxEntry != "${_keep1}"
    ${AndIf} $NyxEntry != "${_keep2}"
    ${AndIf} $NyxEntry != "${_keep3}"
      ${If} ${FileExists} "${_dir}\$NyxEntry\*"
        RmDir /r "${_dir}\$NyxEntry"
      ${Else}
        Delete "${_dir}\$NyxEntry"
      ${EndIf}
    ${EndIf}
    ClearErrors
    FindNext $NyxFind $NyxEntry
  ${Loop}
  FindClose $NyxFind
!macroend

; The «delete app data» box stands for accounts, settings and caches, but Tauri's own
; handling removes the whole app data folder, and with it the default game folder:
; a player reinstalling the launcher lost builds and worlds played for weeks. The
; box is taken over before Tauri acts on it and the same folders are emptied here,
; keeping the builds (minecraft\profiles), their list and the pointer to a game
; folder picked by hand. The launcher adopts kept build folders on the next start.
!macro NyxWipeKeepingBuilds _roaming _local
  RmDir /r "${_local}"
  !insertmacro NyxWipeDirExcept "${_roaming}" "minecraft" "profiles.json" "game-root.txt"
  !insertmacro NyxWipeDirExcept "${_roaming}\minecraft" "profiles" "-" "-"
  RmDir "${_roaming}\minecraft"
  RmDir "${_roaming}"
!macroend

; What the uninstaller always removes, «delete app data» box or not: the WebView2
; caches (never the page's own storage), the autostart entries and the GPU
; choices for our java. Accounts and settings
; stay unless the player ticks the box; builds and worlds stay always. The page keeps the
; account list, the statistics opt-out and its other settings in WebView2's Local
; Storage and IndexedDB, so those folders are left alone here. A game folder picked
; by hand is never removed — it may be shared with another launcher. Updates
; (/UPDATE) keep everything.
!macro NyxCleanTraces
  ${If} $UpdateMode <> 1
    SetShellVarContext current
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\Cache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\Code Cache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\GPUCache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\DawnGraphiteCache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\DawnWebGPUCache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\Default\Service Worker\CacheStorage"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\GrShaderCache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\GraphiteDawnCache"
    RmDir /r "$LOCALAPPDATA\net.millida.launcher\EBWebView\ShaderCache"
    RmDir /r "$APPDATA\net.millida.launcher\tmp"
    ; The notification id the launcher registers for toasts when there is no Start menu shortcut.
    DeleteRegKey HKCU "Software\Classes\AppUserModelId\net.millida.launcher"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Nyx Launcher"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Nyx Launcher"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Nodra Launcher"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Nodra Launcher"
    !insertmacro NyxDropGpuPrefs "$APPDATA\net.millida.launcher\"
    ${If} $NyxGameRoot != ""
      ; Only the launcher's own java folder: a shared root such as D:\Games\ holds
      ; other launchers' java too, and their graphics choices are not ours to drop.
      !insertmacro NyxDropGpuPrefs "$NyxGameRoot\runtime\"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  StrCpy $NyxWipe 0
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    StrCpy $DeleteAppDataCheckboxState 0
    StrCpy $NyxWipe 1
  ${EndIf}
  !insertmacro NyxReadGameRoot
  !insertmacro NyxFreeInstallDir
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete /REBOOTOK "$INSTDIR\*${NYX_ASIDE}*"
  Delete "$INSTDIR\${NYX_MAIN_EXE}${NYX_STAGED}"
  !insertmacro NyxCleanTraces
  ${If} $NyxWipe = 1
    SetShellVarContext current
    !insertmacro NyxWipeKeepingBuilds "$APPDATA\net.millida.launcher" "$LOCALAPPDATA\net.millida.launcher"
  ${EndIf}
!macroend
