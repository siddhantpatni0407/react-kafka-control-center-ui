#!/bin/sh
# Writes /usr/share/nginx/html/config.js from environment variables at container start.
set -eu

# Escape backslashes and double quotes so a value cannot break out of the JS string.
escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'
}

cat > /usr/share/nginx/html/config.js <<EOF
window.__APP_CONFIG__ = {
  producerUrl: "$(escape "${PRODUCER_URL:-}")",
  consumerUrl: "$(escape "${CONSUMER_URL:-}")",
  adminUsername: "$(escape "${ADMIN_USERNAME:-}")"
};
EOF

echo "Runtime config written: producer=${PRODUCER_URL:-} consumer=${CONSUMER_URL:-}"
