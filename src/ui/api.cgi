#!/bin/bash
#----------------------------------------------------------
# DSM Email Styler - API CGI (runs as the package user)
#----------------------------------------------------------

PKG_NAME="EmailStyler"
PKG_ROOT="/var/packages/${PKG_NAME}"
LOG_FILE="${PKG_ROOT}/var/api.log"
HELPER="${PKG_ROOT}/target/bin/helper/emailstyler-helper"
AUTHENTICATE="/usr/syno/synoman/webman/modules/authenticate.cgi"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "${LOG_FILE}"
}

echo "Content-Type: application/json; charset=utf-8"
echo "Cache-Control: no-store"
echo ""

fail() {
    log "[ERROR] $1"
    echo "{\"success\":false,\"output\":\"$1\"}"
    exit 0
}

# Only this app's own requests: a custom header cannot be set cross-site.
[[ "$REQUEST_METHOD" == "POST" && "$HTTP_X_EMAIL_STYLER" == "1" ]] || fail "Request rejected"

# Only a logged in DSM administrator. authenticate.cgi prints the user name.
# GET and no stdin, so it leaves our POST data alone.
user=$(REQUEST_METHOD=GET "$AUTHENTICATE" </dev/null 2>/dev/null)
[[ -n "$user" ]] || fail "Not logged in to DSM"
id -nG -- "$user" 2>/dev/null | tr ' ' '\n' | grep -qx administrators ||
    fail "Only administrators can use Email Styler"

urldecode() { : "${*//+/ }"; echo -e "${_//%/\\x}"; }
declare -A PARAM
CONTENT_LENGTH=${CONTENT_LENGTH:-0}
[[ "$CONTENT_LENGTH" =~ ^[0-9]+$ && "$CONTENT_LENGTH" -le 20000 ]] || fail "Request too large"
POST_DATA=""
if [[ "$CONTENT_LENGTH" -gt 0 ]]; then
    read -r -n "$CONTENT_LENGTH" POST_DATA
fi
IFS='&' read -ra pairs <<< "$POST_DATA"
for pair in "${pairs[@]}"; do
    IFS='=' read -r key val <<< "$pair"
    case "$key" in
        action|tags) PARAM[$key]="$(urldecode "$val")" ;;
    esac
done

ACTION="${PARAM[action]}"
TAGS="${PARAM[tags]}"
[[ -z "$TAGS" || "$TAGS" =~ ^[A-Za-z0-9_,]+$ ]] || fail "Bad template list"

case "$ACTION" in
    list|undo) args=("$ACTION") ;;
    preview|apply) args=("$ACTION"); [[ -n "$TAGS" ]] && args+=("$TAGS") ;;
    *) fail "Invalid action" ;;
esac

log "Request: ${ACTION} ${TAGS} (${user})"
[[ -u "$HELPER" ]] || fail "emailstyler-helper missing or not setuid"

out=$("$HELPER" "${args[@]}" 2>>"${LOG_FILE}")
[[ -n "$out" ]] || fail "No answer from the helper. See api.log."
printf '%s\n' "$out"
