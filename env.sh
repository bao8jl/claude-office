# Nạp trước khi build: mọi bộ nhớ đệm nằm ở ổ D.
R=/d/Luau/claude-office
export PATH="/d/nodejs:$(cygpath -u "$USERPROFILE")/.cargo/bin:$PATH"
export npm_config_cache="D:/Luau/claude-office/.tools/npm-cache"
export CARGO_HOME="D:/Luau/claude-office/.tools/cargo"
export CARGO_TARGET_DIR="D:/Luau/claude-office/.tools/target"
