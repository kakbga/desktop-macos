# 由 scripts/generate.cjs 生成，请勿手动修改。
PACKAGE_VERSION='4.0.1'
PACKAGE_ARCH='arm64'
PATCH_FILES='main.js renderer.js'

original_sha() {
  case "$1" in
    main.js) printf '%s' '4c96b4bb1d2667b65d2a8570a7777e6ad0c412413eca683cfa85de8ff1d1ed53' ;;
    renderer.js) printf '%s' '4e5b0ed16e2d62b2e820e6cc01149e8a6ca600e9878d9febd8f3e2ac72c5f68f' ;;
  esac
}

translated_sha() {
  case "$1" in
    main.js) printf '%s' '013946275e9ea5d86b8b9e2cf1ea2f16b4dceb9e00d5e465fe577877c5365fa4' ;;
    renderer.js) printf '%s' '7506f6948d9a09b3e36e7ad229bbba2f2f4815f3e9f14f0d955bc5de676e99e1' ;;
  esac
}
