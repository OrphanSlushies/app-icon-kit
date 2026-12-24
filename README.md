# App Icon Kit

A Windows program (Electron, offline, no admin) for designing a matching set of icons for your own apps, and
for applying a new name and icon to those apps for real.

## What it does

- Design an icon per app: Suite style (dark tile, coloured border, symbol in the app colour), Suite letters, or Glass.
- Export icon packs: Windows `.ico`, Mac `.icns`, Chrome extension and web PNG sizes, as a zip.
- **Save applies the name and icon to the linked app**:
  - Windows apps: writes `%APPDATA%\App Icon Kit\brands\<id>.json/.png/.ico` (the app reads it), and since 1.6.0 also
    patches the `.exe` file's icon and version info, renames the `.exe` to the new name, replaces the `.ico` in the
    app's folder, and points Desktop / Start menu / taskbar shortcuts at the new `.exe`. The app must be closed.
  - Chrome extensions: rewrites `manifest.json` (`name`, `default_title`) and the icon files it lists.
  - GitHub: with a token in Settings (stored encrypted), commits the renamed manifest and icons to the extension's repo.
    Since 1.7.0 the kit finds the extension's folder in the repo itself, and an extension can be linked to GitHub only.
  - **Publish update** (1.7.0): for Firefox extensions with an `update_url` in their repo. Raises the version, builds the
    `.xpi`, adds it to `updates.json` with its sha256, and commits it all at once.
- Updates itself: save `app-icon-kit-update-vX.Y.Z.zip` into the app's folder and click Install update.

## Layout

- `app/` – the app (what goes in `resources\app.asar`). `app/exe.js` does the `.exe` side, using a bundled
  copy of [resedit](https://github.com/jet2jet/resedit-js) in `app/vendor/`.
- `releases/` – the small update zips, from 1.7.0 on.
- `build/build.sh` – builds `App-Icon-Kit-<version>-win-x64.zip` and the small update zip on Linux or macOS.

## Build

```sh
cd build/tools && npm install && cd ..
curl -L -o electron.zip https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip
bash build.sh        # output in build/out/
```

See `HOW TO INSTALL.txt` for running it. The program is not code-signed, so Windows SmartScreen asks once.

MIT license. Electron is © Electron contributors (MIT).
