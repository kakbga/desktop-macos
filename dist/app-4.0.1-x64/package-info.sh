# 由 scripts/generate.cjs 生成，请勿手动修改。
PACKAGE_VERSION='4.0.1'
PACKAGE_ARCH='x64'
PATCH_FILES='main.js renderer.js'

original_sha() {
  case "$1" in
    main.js) printf '%s' '4c96b4bb1d2667b65d2a8570a7777e6ad0c412413eca683cfa85de8ff1d1ed53' ;;
    renderer.js) printf '%s' '9b64a7ed9ff35708f4fbaf8d89ef088834945610e9acb2375702196593185911' ;;
  esac
}

translated_sha() {
  case "$1" in
    main.js) printf '%s' '013946275e9ea5d86b8b9e2cf1ea2f16b4dceb9e00d5e465fe577877c5365fa4' ;;
    renderer.js) printf '%s' '0706b4e9a416cbd143abaa1efe1bd095d1b51e62cd87722997493e6f7daca96f' ;;
  esac
}
