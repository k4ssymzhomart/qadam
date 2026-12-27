#!/usr/bin/env bash
# A copy of a database that opens only with its passphrase, kept outside the repository (docs/03 §20.3 item 5, P7 §9.5).
# Together with the owner: before a risky push, the day before the launch and after it. Docker has to run.
#   set -a; source .env.prod.local; set +a; scripts/backup-db.sh --remote="$SUPABASE_PROJECT_REF"
#   scripts/backup-db.sh --local
# Roles, schema and data go to ~/qadam-backups/<date>/. The passphrase belongs in the password manager: nothing else opens them.
# Files in Storage (works, covers, certificates, seals) are in no dump. Keep the original seal PNGs in a private folder.
#
# Restore drill. It empties the LOCAL database, so nobody else may be using it:
#   db() { docker exec -i supabase_db_qadam psql -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
#   pnpm exec supabase db reset --no-seed
# The migrations fill three tables that are in the dump too:
#   db -c 'truncate storage.buckets, private.status_transitions, private.blocked_email_domains cascade'
#   openssl enc -d -aes-256-cbc -md sha256 -pbkdf2 -iter 600000 -in <the data file> | db -q --single-transaction
# These have to be the numbers that this script counted in the dump:
#   db -c 'select (select count(*) from public.profiles) profiles, (select count(*) from public.certificates) certificates,
#          (select count(*) from public.notifications) notifications'
# And at once, because real people are in there until then:
#   pnpm db:reset
#
# A new hosted project gets its schema from the migrations, then the data file in the same way. The schema file is for looking
# things up: it lacks what the migrations add to Supabase's own schemas (triggers of auth.users, policies of storage.objects,
# the nightly job).
set -euo pipefail
cd "$(dirname "$0")/.."

stop() {
  echo "backup-db: $1" >&2
  exit 1
}

# Without a value --remote means the linked project. So the database is always named, and it has to be the one whose
# environment is loaded.
remote=''
case "$#:${1:-}" in
  1:--local) name=local ;;
  1:--remote=*)
    remote=$1
    name=${1#--remote=}
    [[ $name =~ ^[a-z0-9]{20}$ ]] || stop '--remote takes a project ref of 20 letters. Is the env file loaded?'
    [ "$name" = "${SUPABASE_PROJECT_REF:-}" ] || stop 'another project than SUPABASE_PROJECT_REF of the loaded env file'
    url=${SUPABASE_URL:-}
    [ "${url%/}" = "https://$name.supabase.co" ] || stop 'another project than SUPABASE_URL of the loaded env file'
    ;;
  *) stop 'name one database: --remote=<project ref> or --local' ;;
esac

umask 077
root=$HOME/qadam-backups
mkdir -p "$root"
if git -C "$root" rev-parse 2>/dev/null; then stop "$root is inside a git repository"; fi

IFS= read -rsp "Passphrase for the backup of $name (12 characters or more): " passphrase || stop 'no passphrase'
echo >&2
IFS= read -rsp 'Once more: ' again || stop 'no passphrase'
echo >&2
[ "$passphrase" = "$again" ] || stop 'the two passphrases differ'
[ "${#passphrase}" -ge 12 ] || stop 'the passphrase is shorter than 12 characters'

files=$root/$(date "+%F/$name-%H%M%S")
mkdir -p "${files%/*}"
trap 'rm -f "$files"-*.part' EXIT

# Through a pipe of the shell: a passphrase among the arguments would be in the list of processes.
crypt() { openssl enc -aes-256-cbc -md sha256 -pbkdf2 -iter 600000 -pass file:<(printf %s "$passphrase") "$@"; }

# One dump, encrypted on its way to the disk. Then it is opened again: a file that is cut off or does not open is no backup.
save() {
  local file=$files-$1.sql.enc.part
  shift
  # "text" keeps the errors out of the dump: started by an agent, the CLI writes them to the same place.
  pnpm exec supabase db dump --output-format text ${remote:+"$remote"} "$@" </dev/null | crypt -out "$file" ||
    stop 'the dump has failed, nothing is saved'
  crypt -d -in "$file" | LC_ALL=C awk '
    /^COPY "public"\."(profiles|certificates|notifications)" / { split($2, part, "\""); table = part[4]; rows = 0; next }
    table && $0 == "\\." { printf "%s in the dump: %d\n", table, rows; table = "" }
    table { rows++ }
    /^-- PostgreSQL database (cluster )?dump complete$/ { complete = 1 }
    END { exit !complete }' || stop 'the dump is not complete, nothing is saved'
}
save roles --role-only --keep-comments
save schema --keep-comments
# The role that restores may not write to these two tables of Supabase, and they are empty.
save data --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes

for part in "$files"-*.part; do mv "$part" "${part%.part}"; done
echo 'Saved, encrypted:'
ls "$files"-*
