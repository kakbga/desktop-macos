# 由 scripts/generate.cjs 生成，请勿手动修改。
PACKAGE_VERSION='4.0.0'
PACKAGE_ARCH='arm64'
PATCH_FILES='main.js renderer.js'

original_sha() {
  case "$1" in
    main.js) printf '%s' '4c283052a236cc77038e26cda6d0756dd526fb041f0344464c904368a2d97c5b' ;;
    renderer.js) printf '%s' 'e495c85767d5aa59f324fca0b1b72ea06b4e06598a7e0c273a9d6fab222a4eaa' ;;
  esac
}

translated_sha() {
  case "$1" in
    main.js) printf '%s' '8d1b32053b0b0ce7cb8180aa7126ed7fa2a002cedefd53bc4e6fb8fbcb44fd86' ;;
    renderer.js) printf '%s' 'c781558ba1ac76d21b67aafd54dc1b69efe592473f6c575ec09b0e4d44f03248' ;;
  esac
}
