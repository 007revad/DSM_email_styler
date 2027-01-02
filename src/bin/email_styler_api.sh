#!/bin/bash
#----------------------------------------------------------
# DSM Email Styler - root-run wrapper. Started by emailstyler-helper on
# DSM 7, and by api.cgi on DSM 6.
#
# Usage:
#   email_styler_api.sh list
#   email_styler_api.sh preview [Tag1,Tag2]
#   email_styler_api.sh apply Tag1,Tag2
#   email_styler_api.sh undo
#   email_styler_api.sh selfheal
#
# Writes nothing in the package's var folder: the package user owns it,
# so root must not write files there.
#----------------------------------------------------------

PKG_NAME="EmailStyler"
TARGET_DIR="/var/packages/${PKG_NAME}/target"
BIN_DIR="${TARGET_DIR}/bin"
# On DSM 6 python3 comes from the Python3 package, in /usr/local/bin.
PATH="${PATH}:/usr/local/bin"
# Root only, and kept when the package is uninstalled.
BACKUP_DIR="/usr/syno/etc/notification/email_styler_backups"

# postinst runs as the package user, so the files start out owned by it.
# Take them over on every call.
self_heal() {
    local f
    # DSM 6 runs the app as root and has no package user to hand files to.
    [[ $(/usr/syno/bin/synogetkeyvalue /etc.defaults/VERSION majorversion) -ge 7 ]] || return 0
    for f in "$TARGET_DIR" "$BIN_DIR" "$BIN_DIR/helper"; do
        [[ -d "$f" ]] || continue
        if [[ "$(stat -L -c '%U' "$f")" != "root" ]]; then
            chown "root:${PKG_NAME}" "$f" && chmod 555 "$f"
        fi
    done
    for f in "$BIN_DIR"/*; do
        [[ -f "$f" && ! -L "$f" ]] || continue
        if [[ "$(stat -c '%U' "$f")" != "root" ]]; then
            chown "root:${PKG_NAME}" "$f" && chmod 550 "$f"
        fi
    done
}

styler() {
    python3 -I -B -X utf8 "${BIN_DIR}/dsm_mail_styler.py" "$@" --backup-dir "$BACKUP_DIR"
}

# Print {"success":..,"<key>":"<stdin as text>"}
as_json() {
    python3 -I -X utf8 -c 'import json,sys
print(json.dumps({"success": sys.argv[1] == "0", sys.argv[2]: sys.stdin.read()}))' "$1" "$2"
}

self_heal

ACTION="$1"
TAGS=()
if [[ -n "$2" ]]; then
    if ! [[ "$2" =~ ^[A-Za-z0-9_]+(,[A-Za-z0-9_]+)*$ ]]; then
        echo "Bad template list" | as_json 1 output
        exit 1
    fi
    IFS=',' read -ra TAGS <<< "$2"
fi

case "$ACTION" in
list)
    # stdout only: warnings go to stderr, which api.cgi adds to api.log.
    if out=$(styler list --json); then
        echo "{\"success\":true,\"mails\":${out}}"
    else
        styler list --json 2>&1 >/dev/null | as_json 1 output
    fi
    ;;
preview)
    # Messages go to stderr, which api.cgi adds to api.log.
    if out=$(styler preview "${TAGS[@]}" -o -); then
        echo "$out" | as_json 0 html
    else
        echo "Preview failed. See api.log." | as_json 1 output
    fi
    ;;
apply)
    if [[ ${#TAGS[@]} -eq 0 ]]; then
        echo "No mails selected" | as_json 1 output
        exit 0
    fi
    out=$(styler apply "${TAGS[@]}" --yes 2>&1)
    echo "$out" | as_json $? output
    ;;
undo)
    out=$(styler undo --yes 2>&1)
    echo "$out" | as_json $? output
    ;;
selfheal)
    echo '{"success":true}'
    ;;
*)
    echo "Unknown action" | as_json 1 output
    exit 1
    ;;
esac
