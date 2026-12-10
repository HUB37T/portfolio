#!/usr/bin/env bash
# Send the live content to the private backup repository. Only content.json and uploads/ are named,
# so the password file in the same folder never leaves the server.
set -euo pipefail
data=${PORTO_DATA:-/var/lib/porto}
home=${BACKUP_HOME:-/var/lib/porto-backup}
export GIT_SSH_COMMAND="ssh -i $home/key -o IdentitiesOnly=yes -o UserKnownHostsFile=$home/known_hosts -o StrictHostKeyChecking=yes"

repo() {
  git --git-dir="$home/repo.git" --work-tree="$data" \
    -c user.name='hub37t.dev admin' -c user.email='noreply@hub37t.dev' "$@"
}

cd "$data"
repo fetch -q origin
# a rebuilt server starts with no history: continue from what is already backed up
if ! repo rev-parse -q --verify HEAD >/dev/null && repo rev-parse -q --verify origin/main >/dev/null; then
  repo reset -q origin/main
fi
repo add -- content.json uploads ':(exclude)uploads/*.tmp'
repo diff --cached --quiet || repo commit -qm "Save from the admin page"
# pushed even when nothing is new, so a push that failed earlier is retried
repo push -q origin HEAD:main
# saved again meanwhile: go once more, the path unit does not see changes made while this runs
repo diff --quiet -- content.json || exec bash "${BASH_SOURCE[0]}"
