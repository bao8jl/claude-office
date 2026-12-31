# Nạp trước khi build bằng Git Bash: bộ nhớ đệm nằm ngay trong .tools của dự án, không rải ra ổ C. Không bắt buộc.
R="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -W)"
export PATH="$(cygpath -u "$USERPROFILE")/.cargo/bin:$PATH"
export npm_config_cache="$R/.tools/npm-cache"
export CARGO_HOME="$R/.tools/cargo"
export CARGO_TARGET_DIR="$R/.tools/target"
