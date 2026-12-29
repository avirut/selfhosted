#!/bin/sh
set -eu
config=/etc/caddy/Caddyfile
if [ -n "${SIDELIGHT_TAILSCALE_LOGIN:-}" ]; then
    token=$(cat /run/secrets/sidelight-token)
    [ "${#token}" = 64 ]
    SIDELIGHT_INTERNAL_AUTH=$(printf 'sidelight:%s' "$token" | base64 | tr -d '\n')
    export SIDELIGHT_INTERNAL_AUTH
    unset token
    sed '/^[[:space:]]*@api path /r /etc/caddy/tailnet.caddy' "$config" > /tmp/web.caddy
    grep -q '@tailnetBrowser' /tmp/web.caddy
    config=/tmp/web.caddy
fi
exec caddy run --config "$config" --adapter caddyfile
