#!/usr/bin/env bash
# Install Wine so Windows (NSIS) electron-builder targets can be produced on Linux.
# Idempotent (safe to re-run) and distro-aware (apt / dnf / pacman).
set -euo pipefail

log()  { printf '\n[wine-setup] %s\n' "$*"; }
fail() { printf '[wine-setup] ERROR: %s\n' "$*" >&2; exit 1; }

# 0. Nothing to do if Wine is already present.
if command -v wine >/dev/null 2>&1; then
  version="$(wine --version 2>&1 || true)"
  log "Wine already installed: ${version}"
  exit 0
fi

# 1. Privilege helper: use sudo when not already root.
if [[ "$(id -u)" -eq 0 ]]; then
  SUDO=()
else
  command -v sudo >/dev/null 2>&1 || fail "Root privileges required. Run as root or install sudo."
  SUDO=(sudo)
fi
run() { "${SUDO[@]}" "$@"; }

# 2. Detect the package manager.
detect_pm() {
  local pm
  for pm in apt-get dnf pacman; do
    command -v "$pm" >/dev/null 2>&1 && { printf '%s\n' "$pm"; return 0; }
  done
  return 1
}
PM="$(detect_pm || true)"
[[ -n "${PM}" ]] || fail "Unsupported distro: none of apt-get, dnf, pacman were found."
log "Detected package manager: ${PM}"

case "${PM}" in
  apt-get)
    # Non-interactive apt (avoids EULA/config prompts hanging the install).
    export DEBIAN_FRONTEND=noninteractive
    export APT_LISTCHANGES_FRONTEND=none

    native_arch="$(dpkg --print-architecture)"
    if [[ "${native_arch}" != "amd64" ]]; then
      log "Native arch is ${native_arch}; installing Wine for that arch only."
      run apt-get update
      run apt-get install -y --no-install-recommends wine
    else
      # 32-bit Wine is needed for rcedit-ia32.exe (exe icon/version stamping).
      if dpkg --print-foreign-architectures | grep -qx i386; then
        log "i386 architecture already enabled."
      else
        log "Enabling i386 architecture..."
        run dpkg --add-architecture i386
      fi
      run apt-get update
      log "Installing wine (64-bit) and wine32 (32-bit)..."
      # Some mirrors lack wine32; fall back to the wine meta-package alone.
      run apt-get install -y --no-install-recommends wine wine32 || \
        run apt-get install -y --no-install-recommends wine
    fi
    ;;

  dnf)
    log "Installing wine (64-bit) and wine.i686 (32-bit)..."
    run dnf install -y wine wine.i686 || run dnf install -y wine
    ;;

  pacman)
    conf=/etc/pacman.conf
    need_sync=0
    if grep -q '^#\[multilib\]' "${conf}" 2>/dev/null; then
      log "Enabling the [multilib] repository..."
      run sed -i '/^#\[multilib\]/,+1 s/^#//' "${conf}"
      need_sync=1
    fi
    if [[ "${need_sync}" -eq 1 ]]; then
      run pacman -Sy
    fi
    log "Installing wine and 32-bit runtime libraries..."
    run pacman -S --noconfirm --needed wine lib32-glibc lib32-libldap lib32-libx11 lib32-alsa-lib
    ;;
esac

# 3. Verify.
log "Verifying installation..."
if ! command -v wine >/dev/null 2>&1; then
  fail "wine binary not found after installation."
fi
version="$(wine --version 2>&1 || true)"
[[ -n "${version}" ]] || fail "wine --version produced no output."
log "Success. Installed: ${version}"
