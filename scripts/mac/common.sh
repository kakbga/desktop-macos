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

app_arch() {
  local binary="${APP}/Contents/MacOS/GitHub Desktop"
  [ -f "${binary}" ] || die "找不到主程序：${binary}"
  command -v lipo >/dev/null 2>&1 || die '系统中找不到 lipo，无法判断 App 架构'
  local archs
  archs="$(lipo -archs "${binary}" 2>/dev/null || true)"
  case "${archs}" in
    arm64) printf 'arm64' ;;
    x86_64) printf 'x64' ;;
    '') die '无法读取 App 架构' ;;
    *) die "无法匹配的 App 架构：${archs}" ;;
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
  current="$(app_arch)"
  [ "${current}" = "${PACKAGE_ARCH}" ] || die "架构不匹配：本包适用于 ${PACKAGE_ARCH}，当前 App 是 ${current}"
}

ensure_writable() {
  [ -w "${RES}" ] || die "没有写入权限。请改用：sudo bash $(basename "$0")"
}

lock_patch() {
  LOCK="${RES}/.zh-cn.lock"
  if ! mkdir "${LOCK}" 2>/dev/null; then
    local owner=''
    [ -f "${LOCK}/pid" ] && owner="$(cat "${LOCK}/pid" 2>/dev/null || true)"
    if [ -n "${owner}" ] && kill -0 "${owner}" 2>/dev/null; then
      die '另一个安装或恢复操作正在进行，请稍后重试'
    fi
    info '清理上次操作残留的锁目录…'
    rm -rf "${LOCK}"
    mkdir "${LOCK}" 2>/dev/null || die '无法创建锁目录，请检查写入权限'
  fi
  printf '%s\n' "$$" > "${LOCK}/pid" 2>/dev/null || true
}
unlock_patch() {
  if [ -n "${LOCK:-}" ]; then
    rm -f "${LOCK}/pid" 2>/dev/null || true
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
