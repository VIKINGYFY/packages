#!/usr/bin/env bash
# Keep the documented local build command available from any working directory.
set -euo pipefail
exec "$(dirname "${BASH_SOURCE[0]}")/../.github/scripts/build-deb-packages.sh" "$@"
