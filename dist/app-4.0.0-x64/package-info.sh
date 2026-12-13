# 由 scripts/generate.cjs 生成，请勿手动修改。
PACKAGE_VERSION='4.0.0'
PACKAGE_ARCH='x64'
PATCH_FILES='main.js renderer.js'

original_sha() {
  case "$1" in
    main.js) printf '%s' '4c283052a236cc77038e26cda6d0756dd526fb041f0344464c904368a2d97c5b' ;;
    renderer.js) printf '%s' 'ab4cc3d2145682cd2e4896c42a6c3333749e2a50fb382e44879228b6165ab189' ;;
  esac
}

translated_sha() {
  case "$1" in
    main.js) printf '%s' '8d1b32053b0b0ce7cb8180aa7126ed7fa2a002cedefd53bc4e6fb8fbcb44fd86' ;;
    renderer.js) printf '%s' '79ebf3b3791f1e3309a1a0b93811cf76b7d80774395538967089d7ed3dad7700' ;;
  esac
}
