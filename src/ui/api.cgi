#!/bin/bash
#----------------------------------------------------------
# DSM Email Styler - API CGI (runs as the package user)
#----------------------------------------------------------

PKG_NAME="EmailStyler"
PKG_ROOT="/var/packages/${PKG_NAME}"
HELPER="${PKG_ROOT}/target/bin/helper/emailstyler-helper"
AUTHENTICATE="/usr/syno/synoman/webman/modules/authenticate.cgi"

# Get DSM major version
dsm=$(/usr/syno/bin/synogetkeyvalue /etc.defaults/VERSION majorversion)
if [[ $dsm -ge 7 ]]; then
    VAR_DIR="${PKG_ROOT}/var"
else
    VAR_DIR="${PKG_ROOT}/etc"
fi

LOG_FILE="${VAR_DIR}/api.log"

API_SCRIPT="${PKG_ROOT}/target/bin/email_styler_api.sh"

if [[ ! -f "${LOG_FILE}" ]]; then
    touch "${LOG_FILE}"
    chown "${PKG_NAME}:${PKG_NAME}" "${LOG_FILE}"
    chmod 644 "${LOG_FILE}"
fi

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

# Runs the privileged wrapper and captures stdout/rc.
# DSM 7: CGI runs as the package user, so escalation goes through the
# setuid helper, which enforces its own fixed action/argc whitelist
# before it ever calls into email_styler_api.sh.
# DSM 6: CGI already runs as root, so email_styler_api.sh is called
# directly - the DSM6 build doesn't ship the helper or conf/privilege
# at all (both are stripped in the release workflow's noarch step).
# Sets RUN_RC and RUN_OUT.
run_privileged() {
    if [[ $dsm -ge 7 ]]; then
        if [[ ! -u "$HELPER" ]]; then
            RUN_OUT="emailstyler-helper missing or not setuid"
            RUN_RC=1
            log "[ERROR] $RUN_OUT"
            return
        fi
        RUN_OUT=$("$HELPER" "$@" 2>>"${LOG_FILE}")
    else
        RUN_OUT=$("$API_SCRIPT" "$@" 2>>"${LOG_FILE}")
    fi
    RUN_RC=$?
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
run_privileged "${args[@]}"
[[ -n "$RUN_OUT" ]] || fail "No answer. See api.log."
# The helper's own error message is plain text, not JSON.
[[ "$RUN_OUT" == "{"* ]] || fail "$RUN_OUT"
printf '%s\n' "$RUN_OUT"
