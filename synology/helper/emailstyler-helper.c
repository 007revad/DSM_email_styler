/*
 * emailstyler-helper.c
 *
 * Narrow setuid-root launcher for DSM Email Styler.
 * Installed by DSM owner root:<package>, mode 6550 (setuid), from conf/privilege.
 *
 * It only ever runs one hardcoded script, with a whitelisted subcommand and,
 * for preview and apply, one comma separated list of template names.
 */

#define _GNU_SOURCE
#include <unistd.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <sys/stat.h>

#ifndef TARGET_SCRIPT
#define TARGET_SCRIPT "/var/packages/EmailStyler/target/bin/email_styler_api.sh"
#endif

#define MAX_TAGS_LEN 4000

static int valid_tags(const char *s)
{
    size_t len = strlen(s);
    if (len == 0 || len > MAX_TAGS_LEN)
        return 0;
    return strspn(s, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
                     "0123456789_,") == len;
}

int main(int argc, char *argv[])
{
    if (argc < 2) {
        fprintf(stderr, "emailstyler-helper: missing subcommand\n");
        return 1;
    }
    const char *cmd = argv[1];
    int no_arg = !strcmp(cmd, "list") || !strcmp(cmd, "undo") ||
                 !strcmp(cmd, "selfheal") || !strcmp(cmd, "preview");
    int tags = !strcmp(cmd, "preview") || !strcmp(cmd, "apply");

    if (!((argc == 2 && no_arg) || (argc == 3 && tags && valid_tags(argv[2])))) {
        fprintf(stderr, "emailstyler-helper: rejected request\n");
        return 1;
    }

    /* setuid binary gives us euid=0; promote ruid too so the exec'd
     * script is genuinely root, not just effectively root. */
    if (setuid(0) != 0) {
        perror("emailstyler-helper: setuid(0) failed");
        return 1;
    }

    /* Sanitize environment: fixed PATH, no inherited surprises. */
    if (clearenv() != 0) {
        fprintf(stderr, "emailstyler-helper: clearenv failed\n");
        return 1;
    }
    setenv("PATH", "/usr/bin:/bin:/usr/sbin:/sbin:/usr/syno/bin:/usr/syno/sbin", 1);
    setenv("HOME", "/root", 1);
    umask(022);
    if (chdir("/") != 0) {
        perror("emailstyler-helper: chdir failed");
        return 1;
    }

    /* argv[2] is NULL when argc == 2, which ends the list early. */
    execl(TARGET_SCRIPT, TARGET_SCRIPT, cmd, argv[2], (char *)NULL);

    perror("emailstyler-helper: execl failed");
    return 1;
}
