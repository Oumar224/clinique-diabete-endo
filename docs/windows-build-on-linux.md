# Building the Windows (NSIS) installer on Linux

## Why Wine is required

`npm run build` ends with:

```
electron-builder --win nsis --publish always
```

On a non-Windows host, electron-builder executes Windows tooling through Wine:

- `makensis.exe` (NSIS) — produces the installer.
- `rcedit` (`rcedit-x64.exe` / `rcedit-ia32.exe`) — stamps the EXE icon and version info
  (`win.signAndEditExecutable` defaults to `true`).

So Wine 2.0+ is mandatory. **No code-signing certificate is configured**, so a cert is
*not* needed — only Wine. NSIS does not require Mono. Because `rcedit-ia32.exe` is a
32-bit Windows binary, both 32-bit and 64-bit Wine should be available.

## One-time setup

From the repository root:

```bash
./scripts/install-wine.sh
```

The script is idempotent and distro-aware (apt / dnf / pacman). On Debian/Ubuntu/Mint
it enables `i386` and installs `wine` + `wine32`. It uses `sudo`, so you will be
prompted for your password.

Verify:

```bash
wine --version    # e.g. wine-9.0
```

## Build

```bash
npm run build
```

## Publishing to GitHub Releases

`--publish always` uploads the artifact, so export a GitHub token in the **same shell**
before building:

```bash
export GH_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxx
npm run build
```

electron-builder reads environment variables only — it does **not** load `.env`.
