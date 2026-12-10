#!/usr/bin/env bash
# Once per server, after install.sh: sudo bash /opt/porto-cms/setup-backup.sh owner/private-repo
# Prints a public key; add it to that repository as a deploy key with write access.
set -euo pipefail
target="${1:?usage: setup-backup.sh owner/private-repo}"
home=/var/lib/porto-backup
as_backup() { sudo -u porto-backup env HOME="$home" "$@"; }

install -d -m 700 -o porto-backup -g porto-backup "$home"
[ -f "$home/key" ] || as_backup ssh-keygen -q -t ed25519 -N '' -C porto-backup -f "$home/key"
# GitHub's published ED25519 host key
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > "$home/known_hosts"
chmod 644 "$home/known_hosts"
[ -d "$home/repo.git" ] || as_backup git init -q --bare -b main "$home/repo.git"
as_backup git --git-dir="$home/repo.git" config core.bare false
as_backup git --git-dir="$home/repo.git" config remote.origin.url "git@github.com:$target.git"
as_backup git --git-dir="$home/repo.git" config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'
cat "$home/key.pub"
