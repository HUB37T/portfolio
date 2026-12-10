#!/usr/bin/env bash
# Check backup.sh against a local stand-in for GitHub: bash cms/test_backup.sh
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/backup.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export PORTO_DATA="$tmp/data" BACKUP_HOME="$tmp/home"
mkdir -p "$PORTO_DATA/uploads" "$PORTO_DATA/history" "$PORTO_DATA/public" "$BACKUP_HOME"
git init -q --bare -b main "$tmp/remote.git"
# the same settings setup-backup.sh makes
new_clone() {
  git init -q --bare -b main "$BACKUP_HOME/repo.git"
  git --git-dir="$BACKUP_HOME/repo.git" config core.bare false
  git --git-dir="$BACKUP_HOME/repo.git" config remote.origin.url "$tmp/remote.git"
  git --git-dir="$BACKUP_HOME/repo.git" config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'
}
new_clone
echo secret > "$PORTO_DATA/password"
echo old > "$PORTO_DATA/history/1.json"
echo page > "$PORTO_DATA/public/index.html"
echo one > "$PORTO_DATA/content.json"

remote() { git --git-dir="$tmp/remote.git" "$@"; }
files() { remote ls-tree -r --name-only main | tr '\n' ' '; }
commits() { remote rev-list --count main; }

bash "$script"                                   # uploads/ still empty
[ "$(files)" = "content.json " ]
echo picture > "$PORTO_DATA/uploads/a.png"
echo half > "$PORTO_DATA/uploads/b.png.tmp"
echo two > "$PORTO_DATA/content.json"
bash "$script"
[ "$(files)" = "content.json uploads/a.png " ]   # no password, history, page or half-written file
[ "$(commits)" = 2 ]
bash "$script"                                   # nothing new, no new commit
[ "$(commits)" = 2 ]

mv "$tmp/remote.git" "$tmp/away.git"             # GitHub unreachable
echo three > "$PORTO_DATA/content.json"
if bash "$script" 2>/dev/null; then echo "a failed push must fail" >&2; exit 1; fi
mv "$tmp/away.git" "$tmp/remote.git"
bash "$script"
[ "$(commits)" = 3 ]
[ "$(remote show main:content.json)" = three ]

cat > "$tmp/remote.git/hooks/pre-receive" <<'EOF'
#!/bin/sh
# save again while the first push is under way
[ -e "$PORTO_DATA/again" ] || { touch "$PORTO_DATA/again"; echo five > "$PORTO_DATA/content.json"; }
EOF
chmod +x "$tmp/remote.git/hooks/pre-receive"
echo four > "$PORTO_DATA/content.json"
bash "$script"
[ "$(remote show main:content.json)" = five ]
[ "$(commits)" = 5 ]

export BACKUP_HOME="$tmp/rebuilt"                # a new server: no history yet, same remote
new_clone
bash "$script"                                   # restored content, nothing new
[ "$(commits)" = 5 ]
echo six > "$PORTO_DATA/content.json"
bash "$script"
[ "$(commits)" = 6 ]
[ "$(files)" = "content.json uploads/a.png " ]
echo "backup ok"
