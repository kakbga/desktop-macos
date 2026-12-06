# macOS 安装/恢复共用逻辑。
set -u

APP="${APP:-}"
RES=""
LOCK=""

die() { printf '错误：%s\n' "$*" >&2; exit 1; }
info() { printf '%s\n' "$*"; }

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    die '系统中找不到 shasum 或 sha256sum'
  fi
}

resolve_app() {
  if [ -n "${APP_PATH:-}" ]; then
    APP="${APP_PATH}"
  elif [ -d '/Applications/GitHub Desktop.app' ]; then
    APP='/Applications/GitHub Desktop.app'
  elif [ -d "${HOME}/Applications/GitHub Desktop.app" ]; then
    APP="${HOME}/Applications/GitHub Desktop.app"
  else
    die '找不到 GitHub Desktop.app，请用 APP_PATH 指定完整路径'
  fi
  RES="${APP}/Contents/Resources/app"
  [ -d "${RES}" ] || die "不是有效的 GitHub Desktop.app：${APP}"
  [ -f "${RES}/package.json" ] || die "缺少 package.json：${RES}"
}

app_version() {
  sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([0-9][0-9.]*\)".*/\1/p' "${RES}/package.json" | head -n 1
}

host_arch() {
  case "$(uname -m)" in
    arm64) printf 'arm64' ;;
    x86_64|amd64)
      if command -v sysctl >/dev/null 2>&1 && [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = '1' ]; then
        printf 'arm64'
      else
        printf 'x64'
      fi
      ;;
    *) printf 'unknown' ;;
  esac
}

app_is_running() {
  command -v pgrep >/dev/null 2>&1 || return 1
  pgrep -f "${APP}/Contents/MacOS/GitHub Desktop" >/dev/null 2>&1 && return 0
  pgrep -f 'GitHub Desktop.app/Contents/MacOS/GitHub Desktop' >/dev/null 2>&1 && return 0
  return 1
}

assert_app_closed() {
  if app_is_running; then
    die 'GitHub Desktop 正在运行，请先完全退出后再执行'
  fi
}

assert_app_version() {
  local current
  current="$(app_version)"
  [ "${current}" = "${PACKAGE_VERSION}" ] || die "版本不匹配：本包只适用于 GitHub Desktop ${PACKAGE_VERSION}，当前是 ${current:-未知}"
}

assert_app_arch() {
  local current
  current="$(host_arch)"
  [ "${current}" = "${PACKAGE_ARCH}" ] || die "架构不匹配：本包适用于 ${PACKAGE_ARCH}，当前系统是 ${current}"
}

ensure_writable() {
  [ -w "${RES}" ] || die "没有写入权限。请改用：sudo bash $(basename "$0")"
}

lock_patch() {
  LOCK="${RES}/.zh-cn.lock"
  mkdir "${LOCK}" 2>/dev/null || die '另一个安装或恢复操作正在进行，请稍后重试'
}
unlock_patch() {
  if [ -n "${LOCK:-}" ]; then
    rmdir "${LOCK}" 2>/dev/null || true
    LOCK=""
  fi
}

resign_app() {
  [ "$(uname -s)" = 'Darwin' ] || return 0
  command -v codesign >/dev/null 2>&1 || return 0
  info '正在重新签名 GitHub Desktop.app（ad-hoc）…'
  if ! codesign --force --deep --sign - "${APP}" >/dev/null 2>&1; then
    info '警告：重新签名失败。如果无法启动，请在终端执行：'
    info "  sudo codesign --force --deep --sign - \"${APP}\""
  fi
}
