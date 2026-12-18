# Noty — lightweight visual Markdown editor (Windows)

Noty is Avinash Verma's fork of [MDFlash](https://github.com/ShinRalexis/MDFlash) 2.0.0. It keeps the original native Win32 host and Milkdown/ProseMirror editing experience, with changes intended to reduce overhead and simplify the window. The original project is by Elecktra Studio and ShinRalexis; see [LICENSE.txt](LICENSE.txt).

## Noty 0.12.0

- The compact, resizable title strip holds document tabs and window controls. Menus are directly below it; native popup menus are built on demand.
- Draft tabs take their first word as their label; saved notes use the actual filename.
- Closing the **main window** retains every open draft, including empty tabs and edits to saved files. Recovery data is stored atomically at `%LOCALAPPDATA%\Noty\session.json` (or the portable local data directory). Explicitly closing a dirty tab still asks whether to save or discard. Additional windows keep the explicit save/discard behavior rather than overwriting the main recovery file.
- Restored and bulk-opened background tabs do not instantiate an editor until visited. After inactivity untouched clean editors may be released, retaining the active tab and one warm inactive editor. Edited tabs remain mounted to preserve undo history.
- Menus and the optional AI panel initialize on demand. External file polling is slower, with immediate checks when the window becomes active. Mermaid was already loaded on demand upstream.
- Existing visual editing, Markdown files, images, math, code blocks, themes, exports, and optional source mode remain available. The WebView2 runtime remains necessary.
- Images pasted before saving a draft remain in the Noty data directory. Saving copies applicable draft images next to the file instead of moving them before the file save succeeds. Unused temporary images are not automatically deleted.

The fork uses a separate Noty profile, registry identity, file association, installer identifier, and executable. It will not overwrite the original MDFlash application or its existing notes. Pasted images in Noty are stored in its local/roaming data directories or beside the document.

## Build on Windows 10/11 (64-bit)

Requirements: Node.js 20+ and LLVM-MinGW (clang and windres available in PATH). Install Inno Setup 6 if an installer is desired.

```bat
build.cmd
build.cmd installer
```

The executable is `build\Noty.exe`; keep its adjacent `app` directory and `WebView2Loader.dll` with it. Installer output is in `dist\`. Microsoft Edge WebView2 Runtime is required. The build keeps upstream lockfile dependencies. A file named `portable` next to the executable enables portable settings/recovery.

## Validate before relying on the new version

Run the dependency-free session regression tests:

```sh
node --experimental-vm-modules tools/noty-session.mjs
```

These use a mocked editor and host, not real Milkdown or Win32. For real Windows integration testing, install root development dependencies (`npm install`), set `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`, launch `build\Noty.exe` with a disposable profile and run `node tools/e2e.mjs`.

Manual checks: drag the blank title-strip area; double-click it to maximize/restore; resize at edges; use the minimize, maximize, close controls; navigate menu items and shortcuts; drag tabs; paste Markdown and images; close the main window with a mix of blank, unsaved, and saved-but-edited tabs; reopen and compare contents and active tab. Verify that explicitly discarded drafts do not come back, and that save/reopen preserves images. Check dark/light themes and multiple DPI scales. Test with disposable notes first.

## Memory comparison

Measure the entire process tree rather than the tiny native host alone. Close other instances of the application and compare the same workload in MDFlash and Noty (one blank tab, then 10 restored tabs, then 10 edited tabs). Use Windows PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File tools\measure-memory.ps1 -App MDFlash
powershell -ExecutionPolicy Bypass -File tools\measure-memory.ps1 -App Noty
```

The script reports private working set and private committed bytes for the app and its child processes. WebView2 imposes a baseline memory overhead; this iteration targets memory growth from inactive tabs, not a guaranteed idle RAM figure. Native Windows compilation, rendering and RAM benchmarks still need verification.

## Credits

Original MDFlash: [ShinRalexis / Elecktra Studio](https://github.com/ShinRalexis/MDFlash), MIT © 2026. [Support the original project](https://liberapay.com/MetaDarko). Built on Milkdown, ProseMirror, CodeMirror, KaTeX, Mermaid, cJSON and Microsoft WebView2, whose licenses remain applicable. Noty modifications in this fork retain upstream copyright and license notices.
