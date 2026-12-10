#!/bin/bash
# Runs the alert path of docker/host/hostwatch (judge, check_oom, check_ntp, daily_reboot and
# tg_recover, with notify and tg_send under them) against stubs of curl and journalctl
# (tests/host/hostwatch-stubs) and of timedatectl (a function below), check_cpu's throttled flag
# and its cause against a stand-in /proc/stat, and daily_images against a stand-in for its docker
# calls (dock, a function near the end), and checks what reaches Telegram, what is printed and what
# is saved.
# It sources a copy of hostwatch without its main
# line and with its fixed paths moved into a temporary directory, so this needs no root, Docker,
# network or server. CI runs it on ubuntu-24.04; Git Bash runs it too.
#   bash tests/host/hostwatch.sh
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
T=$(mktemp -d)
out=$T/out
name='' ended=0
# A hostwatch function that fails outside a condition stops this script (set -e): say in which case.
# shellcheck disable=SC2317,SC2329 # called by the EXIT trap
stopped() {
  local rc=$?
  if [ "$ended" -eq 0 ] && [ -n "$name" ]; then
    printf 'not ok - %s: the test stopped here (exit %s)\n' "$name" "$rc"
    if [ -s "$out" ]; then sed 's/^/    | /' "$out"; fi
  fi
  rm -rf "$T"
}
trap stopped EXIT
# What the stubs read: where they keep their logs, and the test bot's token and chat id.
export STUB_STATE=$T/stub STUB_TOKEN=123456:test-token STUB_CHAT=-1001

# The stubs are kept out of tests/host/stubs, which app-deploy.sh puts on its PATH. They run from
# this test's own bin directory, so their mode in git doesn't matter.
mkdir -p "$T/bin"
cp "$root/tests/host/hostwatch-stubs/curl" "$root/tests/host/hostwatch-stubs/journalctl" "$T/bin/"
chmod +x "$T/bin/curl" "$T/bin/journalctl"

# The copy under test: hostwatch without its main line, the stubs first on its PATH, and every
# fixed path the tested functions use moved into $T, each by its own anchored rewrite. A rewrite
# that doesn't take (the line moved or changed) stops the test before anything runs on a real path.
src=$root/docker/host/hostwatch
copy=$T/hostwatch
main_line='main "$@"'
moved=(ENV_FILE APPS_DIR STATE_DIR FLAG_DIR LOCK_DIR REBOOT_FILE TIMESYNC_FILE)
rewrites=(-e "s|^PATH=/usr/sbin:|PATH=$T/bin:/usr/sbin:|" -e '/^main "\$@"$/d')
for v in "${moved[@]}"; do rewrites+=(-e "s|^$v=/|$v=$T/|"); done
sed "${rewrites[@]}" "$src" >"$copy"
# Its last line must be its one main "$@", and the copy must have none.
mains=$(grep -cxF -- "$main_line" "$src" || true)
if [ "$mains" != 1 ] || [ "$(tail -n 1 "$src")" != "$main_line" ] ||
  grep -qxF -- "$main_line" "$copy"; then
  echo "hostwatch's main line moved: update this test"
  exit 1
fi
if ! grep -q "^PATH=$T/bin:" "$copy"; then
  echo "hostwatch's PATH line moved: update this test"
  exit 1
fi
for v in "${moved[@]}"; do
  if [ "$(grep -c "^$v=" "$copy" || true)" != 1 ] || ! grep -q "^$v=$T/" "$copy"; then
    echo "hostwatch's $v line moved: update this test"
    exit 1
  fi
done

# Sourcing runs hostwatch's top level in this shell: set -euo pipefail (this script's own too),
# umask 022, LC_ALL=C and its PATH, from here on the stubs and the system directories only.
# shellcheck source=/dev/null
. "$copy"
PROC_STAT=$T/proc-stat   # check_cpu's counters: the cases below write them
# shellcheck disable=SC2153 # TG_FAILED is hostwatch's flag file, not a misspelt TG_FAILS
for p in "$ENV_FILE" "$APPS_DIR" "$STATE_DIR" "$FLAG_DIR" "$LOCK_DIR" "$REBOOT_FILE" "$TG_FAILED" \
  "$OUTBOX" "$THROTTLED_FLAG" "$THROTTLED_COPY" "$BUSY_LAST" "$TIMESYNC_FILE" "$NTP_ASKED" \
  "$PROC_STAT"; do
  case $p in
    "$T"/*) ;;
    *) echo "hostwatch would use $p, outside the test's directory: update this test"; exit 1 ;;
  esac
done
for c in curl journalctl; do
  if [ "$(command -v "$c" || true)" != "$T/bin/$c" ]; then
    echo "hostwatch would run the real $c: update this test"
    exit 1
  fi
done

# date +%s and date -u +%FT%TZ are the case's clock; any other date is the real one.
# shellcheck disable=SC2317,SC2329 # called by hostwatch's functions, sourced above
date() {
  if [ "$#" -eq 1 ] && [ "$1" = +%s ]; then
    printf '%s\n' "$clock"
  elif [ "$#" -eq 2 ] && [ "$1" = -u ] && [ "$2" = +%FT%TZ ]; then
    command date -u -d "@$clock" +%FT%TZ
  else
    command date "$@"
  fi
}
# timedatectl logs each call and answers what the case put in $STUB_STATE/timedatectl; with no
# answer there it fails. A function, so the real one (CI has it) never runs.
# shellcheck disable=SC2317,SC2329 # called by hostwatch's check_ntp
timedatectl() {
  printf 'timedatectl %s\n' "$*" >>"$STUB_STATE/timedatectl.log"
  cat "$STUB_STATE/timedatectl" 2>/dev/null
}
if [ "$(type -t timedatectl)" != function ]; then
  echo "hostwatch would run the real timedatectl: update this test"
  exit 1
fi

# Git Bash's file systems can't give a directory mode 0700, so install -m 0700 (state_init) fails
# there after making the directory. Only where that probe fails, install runs without its -m.
if ! install -d -m 0700 "$T/mode-probe" 2>/dev/null; then
  # shellcheck disable=SC2317,SC2329 # called by hostwatch's state_init and tg_failed
  install() {
    local -a args=()
    while [ "$#" -gt 0 ]; do
      if [ "$1" = -m ] && [ "$#" -ge 2 ]; then shift 2; else args+=("$1"); shift; fi
    done
    command install "${args[@]}"
  }
fi
rm -rf "$T/mode-probe"

t0=1700000000   # the clock when each case starts
disk85='disk: / is 85% used'
disk95='disk: / is 95% used'
disk50='disk: / is 50% used'
cid=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
scope=/system.slice/docker-$cid.scope
oom_line="oom-kill:constraint=CONSTRAINT_MEMCG,nodemask=(null),cpuset=docker-$cid.scope"
oom_line+=",mems_allowed=0,oom_memcg=$scope,task_memcg=$scope,task=node,pid=4242,uid=1001"
oom_text='oom: kernel killed example-web-1 (node, hit its memory limit)'

env_file() {   # env_file LINE...: hostwatch.env is these lines, read by hostwatch's own load_env
  printf '%s\n' "$@" >"$ENV_FILE"
  load_env >"$out" 2>&1
}
# curl_exits CODE [METHOD]: curl's exit code from now on, for every call or only for that Bot API
# method's calls
curl_exits() { echo "$1" >"$STUB_STATE/curl-exit${2:+-$2}"; }

# A fresh case: empty state as state_init makes it, the test bot in hostwatch.env, a run as the
# 5-minute timer starts one, nothing sent yet, curl answering 0 and the clock at t0.
reset() {
  rm -rf "${T:?}/etc" "${T:?}/var" "${T:?}/run" "$STUB_STATE"
  mkdir -p "${ENV_FILE%/*}" "${REBOOT_FILE%/*}" "$STUB_STATE"
  state_init
  # shellcheck disable=SC2034 # MODE, CLEAR_RUNS and CONTAINERS are read by hostwatch's functions
  MODE=run CLEAR_RUNS=2 TG_FAILS=0 PROBLEMS=0 CONTAINERS=''
  rm -f "$TG_FAILED"
  : >"$STUB_STATE/curl.log"
  curl_exits 0
  clock=$t0
  env_file "BOT_TOKEN=$STUB_TOKEN" "CHAT_ID=$STUB_CHAT"
}

# The next run, SECONDS after t0. Each run is a new process, so its Telegram failures count from 0.
next_run() {   # next_run SECONDS
  clock=$((t0 + $1))
  TG_FAILS=0
  : >"$STUB_STATE/curl.log"
  : >"$STUB_STATE/journalctl.log"
}

# A saved cursor, then a kernel log with a noise line and one container's OOM kill after it.
oom_after_cursor() {
  # shellcheck disable=SC2034 # read by container_name, which names the container by its id
  CONTAINERS="$cid|example-web-1"
  echo test-cursor-1 >"$STATE_DIR/oom-cursor"
  printf '%s\n' 'Memory cgroup out of memory: Killed process 4242 (node)' "$oom_line" \
    >"$STUB_STATE/kernel"
  echo test-cursor-2 >"$STUB_STATE/cursor"
}

# The hostwatch functions run in this shell, never in $(...): a subshell would lose TG_FAILS and
# PROBLEMS. What they print goes to $out, which a failed check shows.
checks=0 failures=0 before=0
start() { name=$1; before=$failures; reset; }
finish() { if [ "$failures" -eq "$before" ]; then printf 'ok - %s\n' "$name"; fi; }
show() {   # show LABEL TEXT
  printf '%s\n' "${2:-(nothing)}" | sed "1s/^/    $1 /; 2,\$s/^/              /"
}
expect() {   # expect WHAT EXPECTED GOT: one check; a failure says what it expected and what it got
  checks=$((checks + 1))
  if [ "$2" = "$3" ]; then return 0; fi
  failures=$((failures + 1))
  printf 'not ok - %s: %s\n' "$name" "$1"
  show 'expected:' "$2"
  show 'got:     ' "$3"
  if [ -s "$out" ] && [ "$3" != "$(cat "$out")" ]; then sed 's/^/    | /' "$out"; fi
}
expect_sent() {   # expect_sent LINE...: this run's Telegram calls ("sendMessage silent|loud text")
  expect 'what reached Telegram' "$(printf '%s\n' "$@")" "$(cat "$STUB_STATE/curl.log")"
}
expect_sent_start() {   # expect_sent_start PREFIX: this run's one Telegram call starts with PREFIX
  local got
  got=$(cat "$STUB_STATE/curl.log")
  if [[ $got == "$1"* && $got != *$'\n'* ]]; then got="$1..."; fi
  expect 'what reached Telegram' "$1..." "$got"
}
expect_said() {   # expect_said LINE: the last call printed this line
  local got=$1
  if ! grep -qxF -- "$1" "$out"; then got=$(cat "$out"); fi
  expect 'what it printed' "$1" "$got"
}
expect_text() {   # expect_text WHAT FILE TEXT: a line of FILE holds TEXT
  local got=$3
  if ! grep -qF -- "$3" "$2" 2>/dev/null; then got=$(cat "$2" 2>/dev/null || true); fi
  expect "$1" "$3" "$got"
}
expect_state() {   # expect_state KEY FIELD=VALUE...: the alert's saved state has these values
  local f=$STATE_DIR/alerts/$1 line want='' got='no saved state'
  shift
  if [ -e "$f" ]; then got=''; fi
  for line in "$@"; do
    want+=$line$'\n'
    if [ -e "$f" ]; then got+=$(grep -m 1 -e "^${line%%=*}=" "$f" || echo "no ${line%%=*}")$'\n'; fi
  done
  expect "the saved state of ${f##*/}" "${want%$'\n'}" "${got%$'\n'}"
}
expect_no_state() {   # expect_no_state KEY: nothing is saved for the alert
  local got='no saved state'
  if [ -e "$STATE_DIR/alerts/$1" ]; then got=$(cat "$STATE_DIR/alerts/$1"); fi
  expect "the saved state of $1" 'no saved state' "$got"
}
expect_flag() {   # expect_flag set|absent: TG_FAILED, which stops the heartbeat while sends fail
  local got='absent'
  if [ -e "$TG_FAILED" ]; then got='set'; fi
  expect 'the tg-failed flag' "$1" "$got"
}
expect_cursor() {   # expect_cursor VALUE: the journal cursor check_oom saved
  local got='no saved cursor'
  if [ -e "$STATE_DIR/oom-cursor" ]; then got=$(cat "$STATE_DIR/oom-cursor"); fi
  expect 'the saved oom cursor' "$1" "$got"
}

start 'notify is defined: judge and check_oom send through it'
expect 'declare -F notify' notify "$(declare -F notify || true)"
finish

start 'a new problem is sent once, printed and saved'
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent "sendMessage loud [server] $disk85"
expect_said "alert: $disk85"
expect_state disk "since=$t0" "last=$t0" level=1 ok=0 "text=$disk85"
expect 'PROBLEMS' 1 "$PROBLEMS"
expect_flag absent
finish

start 'a lasting problem is not sent again within 6 h, then sent as still'
judge disk 1 "$disk85" >"$out" 2>&1
next_run 3600
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent
expect_state disk "since=$t0" "last=$t0"
next_run 21600
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent "sendMessage loud [server] still: $disk85 (for 6 h 0 min)"
expect_state disk "since=$t0" "last=$((t0 + 21600))"
finish

start 'a higher level is sent at once, as CRITICAL, and the episode keeps it'
judge disk 1 "$disk85" >"$out" 2>&1
next_run 300
judge disk 2 "$disk95" >"$out" 2>&1
expect_sent "sendMessage loud [server] CRITICAL $disk95"
expect_state disk "since=$t0" "last=$((t0 + 300))" level=2
next_run 600
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent
expect_state disk level=2
finish

start 'a new offender is sent at once, one already seen is not'
judge unhealthy 2 'unhealthy: example-web-1' ' example-web-1' >"$out" 2>&1
next_run 300
judge unhealthy 2 'unhealthy: example-web-1 example-db-1' ' example-web-1 example-db-1' \
  >"$out" 2>&1
expect_sent 'sendMessage loud [server] CRITICAL unhealthy: example-web-1 example-db-1'
expect_state unhealthy 'items= example-web-1 example-db-1'
next_run 600
judge unhealthy 2 'unhealthy: example-db-1' ' example-db-1' >"$out" 2>&1
expect_sent
finish

start 'two clean runs resolve a problem with one silent line'
judge disk 1 "$disk85" >"$out" 2>&1
next_run 300
judge disk 0 "$disk50" >"$out" 2>&1
expect_sent
expect_state disk ok=1
next_run 600
judge disk 0 "$disk50" >"$out" 2>&1
expect_sent 'sendMessage silent [server] resolved: disk (clear after 10 min)'
expect_said 'alert: resolved: disk (clear after 10 min)'
expect_no_state disk
next_run 900
judge disk 0 "$disk50" >"$out" 2>&1
expect_sent
expect_no_state disk
finish

start 'a failed send saves nothing and sets the flag; the next run sends it'
curl_exits 22
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent "sendMessage loud [server] $disk85"
expect_said 'hostwatch: Telegram did not take the message (curl exit 22)'
expect_no_state disk
expect_flag set
expect 'TG_FAILS' 1 "$TG_FAILS"
next_run 300
curl_exits 0
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent "sendMessage loud [server] $disk85"
expect_state disk "since=$((t0 + 300))" "last=$((t0 + 300))"
expect_flag absent
finish

start 'a failed escalation or repeat leaves the saved state as it was; the next run sends it'
judge disk 1 "$disk85" >"$out" 2>&1
next_run 300
curl_exits 22
judge disk 2 "$disk95" >"$out" 2>&1
expect_sent "sendMessage loud [server] CRITICAL $disk95"
expect_state disk "last=$t0" level=1
next_run 600
curl_exits 0
judge disk 2 "$disk95" >"$out" 2>&1
expect_sent "sendMessage loud [server] CRITICAL $disk95"
expect_state disk "last=$((t0 + 600))" level=2
next_run 22200
curl_exits 22
judge disk 2 "$disk95" >"$out" 2>&1
expect_sent "sendMessage loud [server] still: CRITICAL $disk95 (for 6 h 10 min)"
expect_state disk "last=$((t0 + 600))"
next_run 22500
curl_exits 0
judge disk 2 "$disk95" >"$out" 2>&1
expect_sent "sendMessage loud [server] still: CRITICAL $disk95 (for 6 h 15 min)"
expect_state disk "since=$t0" "last=$((t0 + 22500))"
finish

start 'a failed "resolved" keeps the state; the next clean run sends it'
judge disk 1 "$disk85" >"$out" 2>&1
next_run 300
judge disk 0 "$disk50" >"$out" 2>&1
next_run 600
curl_exits 22
judge disk 0 "$disk50" >"$out" 2>&1
expect_sent 'sendMessage silent [server] resolved: disk (clear after 10 min)'
expect_state disk "since=$t0" ok=1
expect_flag set
next_run 900
curl_exits 0
judge disk 0 "$disk50" >"$out" 2>&1
expect_sent 'sendMessage silent [server] resolved: disk (clear after 15 min)'
expect_no_state disk
expect_flag absent
finish

start 'without a bot alerts are printed and count as delivered, and nothing is sent'
env_file '# no bot set up' 'BOT_TOKEN=' 'CHAT_ID='
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent
expect_said "alert: $disk85"
expect_state disk "since=$t0" "last=$t0"
next_run 300
judge disk 0 "$disk50" >"$out" 2>&1
next_run 600
judge disk 0 "$disk50" >"$out" 2>&1
expect_said 'alert: resolved: disk (clear after 10 min)'
expect_no_state disk
oom_after_cursor
check_oom >"$out" 2>&1
expect_said "alert: $oom_text"
expect_cursor test-cursor-2
expect_sent
expect_flag absent
finish

start 'a malformed BOT_TOKEN sends and saves nothing and sets the flag'
env_file 'BOT_TOKEN=not-a-bot-token' "CHAT_ID=$STUB_CHAT"
expect_said "hostwatch: BOT_TOKEN in $ENV_FILE is not a bot token; no message can be sent"
judge disk 1 "$disk85" >"$out" 2>&1
expect_sent
expect_no_state disk
expect_flag set
finish

start 'after TG_MAX_FAILS failed sends a run calls Telegram no more'
curl_exits 22
for ((i = 1; i <= TG_MAX_FAILS; i++)); do judge "check$i" 1 "check$i: a problem" >"$out" 2>&1; done
expect 'Telegram calls that failed' "$TG_MAX_FAILS" "$(grep -c . "$STUB_STATE/curl.log" || true)"
: >"$STUB_STATE/curl.log"
curl_exits 0
judge swap 1 'swap: 3.0 GiB in use (alert above 2.0 GiB)' >"$out" 2>&1
expect_sent
expect_no_state swap
finish

# getChat can answer while sendMessage is refused (a bot that may not post, a rate limit), so the
# probe must not clear the flag that a send in the same run has just set.
start 'a failed send keeps the flag though getChat answers; a run with nothing to send clears it'
curl_exits 22 sendMessage
judge disk 1 "$disk85" >"$out" 2>&1
tg_recover >"$out" 2>&1
expect_sent "sendMessage loud [server] $disk85"
expect_flag set
next_run 300
judge disk 0 "$disk50" >"$out" 2>&1
tg_recover >"$out" 2>&1
expect_sent getChat
expect_flag absent
finish

start 'hostwatch check prints WARN and CRIT, and sends and saves nothing'
# shellcheck disable=SC2034 # read by judge
MODE=check
judge disk 1 "$disk85" >"$out" 2>&1
expect_said "WARN  $disk85"
judge disk 2 "$disk95" >"$out" 2>&1
expect_said "CRIT  $disk95"
expect_sent
expect_no_state disk
expect 'PROBLEMS' 2 "$PROBLEMS"
finish

start 'the first OOM check saves where the kernel log ends and sends nothing'
printf '%s\n' "$oom_line" >"$STUB_STATE/kernel"
echo test-cursor-1 >"$STUB_STATE/cursor"
check_oom >"$out" 2>&1
expect_sent
expect_cursor test-cursor-1
finish

start 'an OOM check with no kill after the cursor sends nothing and moves the cursor'
echo test-cursor-1 >"$STATE_DIR/oom-cursor"
echo 'a kernel line that is no OOM kill' >"$STUB_STATE/kernel"
echo test-cursor-2 >"$STUB_STATE/cursor"
check_oom >"$out" 2>&1
expect_sent
expect_text 'the journalctl call' "$STUB_STATE/journalctl.log" --after-cursor=test-cursor-1
expect_cursor test-cursor-2
expect 'PROBLEMS' 0 "$PROBLEMS"
finish

start 'an OOM kill after the saved cursor is sent, and the cursor moves on'
oom_after_cursor
check_oom >"$out" 2>&1
expect_sent "sendMessage loud [server] $oom_text"
expect_said "alert: $oom_text"
expect_text 'the journalctl call' "$STUB_STATE/journalctl.log" --after-cursor=test-cursor-1
expect_cursor test-cursor-2
expect 'PROBLEMS' 1 "$PROBLEMS"
finish

start 'an OOM kill that Telegram refuses keeps the old cursor; the next run sends it'
oom_after_cursor
curl_exits 22
check_oom >"$out" 2>&1
expect_sent "sendMessage loud [server] $oom_text"
expect_cursor test-cursor-1
expect_flag set
next_run 300
curl_exits 0
check_oom >"$out" 2>&1
expect_sent "sendMessage loud [server] $oom_text"
expect_text 'the journalctl call' "$STUB_STATE/journalctl.log" --after-cursor=test-cursor-1
expect_cursor test-cursor-2
expect_flag absent
finish

start 'a pending reboot is sent with its package list'
: >"$REBOOT_FILE"
printf '%s\n' example-pkg-a example-pkg-b >"$REBOOT_FILE.pkgs"
daily_reboot >"$out" 2>&1
expect_sent_start 'sendMessage loud [server] reboot: needed (example-pkg-a example-pkg-b'
expect_state reboot "since=$t0" "last=$t0" level=1
finish

start 'the daily run (CLEAR_RUNS=1) resolves after one clean run'
# shellcheck disable=SC2034 # read by judge
CLEAR_RUNS=1
: >"$REBOOT_FILE"
echo example-pkg-a >"$REBOOT_FILE.pkgs"
daily_reboot >"$out" 2>&1
rm "$REBOOT_FILE" "$REBOOT_FILE.pkgs"
next_run 86400
daily_reboot >"$out" 2>&1
expect_sent 'sendMessage silent [server] resolved: reboot (clear after 1 d 0 h)'
expect_no_state reboot
finish

synced_ago() {   # synced_ago SECONDS: timesyncd last touched its file this long before the clock
  mkdir -p "${TIMESYNC_FILE%/*}"
  touch -d "@$((clock - $1))" "$TIMESYNC_FILE"
}
expect_asked() {   # expect_asked [CALL...]: the case's timedatectl calls so far
  local want=''
  if [ "$#" -gt 0 ]; then want=$(printf '%s\n' "$@"); fi
  expect 'the timedatectl calls' "$want" "$(cat "$STUB_STATE/timedatectl.log" 2>/dev/null || true)"
}
answered_ago() {   # answered_ago SECONDS ANSWER: timedatectl's saved answer, this long before the clock
  printf '%s %s\n' "$((clock - $1))" "$2" >"$NTP_ASKED"
}
asked='timedatectl show -p NTPSynchronized --value'

start 'ntp: a fresh file and a yes under NTP_ASK_SECS old: timedatectl is not asked'
synced_ago 600
answered_ago $((NTP_ASK_SECS - 1)) yes
check_ntp >"$out" 2>&1
expect_asked
expect_sent
expect_no_state ntp
expect_text 'the saved answer' "$NTP_ASKED" "$((t0 - NTP_ASK_SECS + 1)) yes"
finish

start 'ntp: the first run asks and saves the answer; the next run trusts it'
synced_ago 600
echo yes >"$STUB_STATE/timedatectl"
check_ntp >"$out" 2>&1
expect_text 'the saved answer' "$NTP_ASKED" "$t0 yes"
next_run 300
check_ntp >"$out" 2>&1
expect_asked "$asked"
expect_sent
expect_no_state ntp
finish

start 'ntp: a yes NTP_ASK_SECS old, or a last answer other than yes, asks again'
synced_ago 600
echo yes >"$STUB_STATE/timedatectl"
answered_ago "$NTP_ASK_SECS" yes
check_ntp >"$out" 2>&1
answered_ago 600 no
check_ntp >"$out" 2>&1
answered_ago 600 nothing
check_ntp >"$out" 2>&1
expect_asked "$asked" "$asked" "$asked"
expect_no_state ntp
finish

start 'ntp: an old, future or missing file asks timedatectl, which says yes'
echo yes >"$STUB_STATE/timedatectl"
answered_ago 600 yes
synced_ago 3600
check_ntp >"$out" 2>&1
synced_ago -60
check_ntp >"$out" 2>&1
rm "$TIMESYNC_FILE"
check_ntp >"$out" 2>&1
expect_asked "$asked" "$asked" "$asked"
expect_sent
expect_no_state ntp
finish

start 'ntp: a no is an alert and is asked again every run; yes resolves it'
synced_ago 60
echo no >"$STUB_STATE/timedatectl"
check_ntp >"$out" 2>&1
expect_sent 'sendMessage loud [server] ntp: the clock is not synchronised (timedatectl says no)'
expect_state ntp "since=$t0" level=1
next_run 300
synced_ago 60
check_ntp >"$out" 2>&1
expect_sent
expect_state ntp "since=$t0" level=1
echo yes >"$STUB_STATE/timedatectl"
for s in 600 900; do
  next_run "$s"
  synced_ago 60
  check_ntp >"$out" 2>&1
done
expect_asked "$asked" "$asked" "$asked"
expect_sent 'sendMessage silent [server] resolved: ntp (clear after 15 min)'
expect_no_state ntp
finish

start 'ntp: a failed timedatectl call is an alert too'
check_ntp >"$out" 2>&1
expect_sent 'sendMessage loud [server] ntp: the clock is not synchronised (timedatectl says nothing)'
expect_text 'the saved answer' "$NTP_ASKED" "$t0 nothing"
finish

start 'ntp: hostwatch check always asks and saves nothing'
# shellcheck disable=SC2034 # MODE is read by check_ntp and judge
MODE=check
synced_ago 60
answered_ago 60 yes
echo yes >"$STUB_STATE/timedatectl"
check_ntp >"$out" 2>&1
expect_asked "$asked"
expect_said 'ok    ntp: the clock is synchronised'
expect_text 'the saved answer' "$NTP_ASKED" "$((t0 - 60)) yes"
finish

# daily_images against a stand-in for dock: an image store in $STUB_STATE/images, one row per
# reference as `docker image ls --digests` prints them ("repo|tag|digest|size"; a pull by digest
# keeps no tag, so its row says <none>, and a case may list a tagged image's digest reference as a
# row of its own too), what each compose file names in $STUB_STATE/compose-<its project directory's
# name>, and the references a container still uses in $STUB_STATE/in-use. Every call is a line in
# $STUB_STATE/dock.log. The listing answers only the exact call daily_images makes.
# shellcheck disable=SC2317,SC2329 # called by hostwatch's daily_images and compose_images
dock() {
  local s=$STUB_STATE before after
  printf '%s\n' "$*" >>"$s/dock.log"
  case "$1 ${2-}" in
    'image prune') echo 'Total reclaimed space: 0B' ;;
    'image ls')
      if [ "$*" != 'image ls --digests --format {{.Repository}}|{{.Tag}}|{{.Digest}}|{{.Size}}' ]; then
        echo "stub dock: unexpected listing: $*" >&2
        return 1
      fi
      cat "$s/images"
      ;;
    'image rm')
      if [ -s "$s/in-use" ] && grep -qxF -- "$3" "$s/in-use"; then return 1; fi
      before=$(wc -l <"$s/images")
      case $3 in
        *@*) awk -F'|' -v r="${3%@*}" -v d="${3#*@}" '!($1 == r && $2 == "<none>" && $3 == d)' "$s/images" ;;
        *) awk -F'|' -v r="${3%:*}" -v t="${3##*:}" '!($1 == r && $2 == t)' "$s/images" ;;
      esac >"$s/images.new"
      mv "$s/images.new" "$s/images"
      after=$(wc -l <"$s/images")
      [ "$after" -lt "$before" ]
      ;;
    'system df') echo 'Images 1GB (reclaimable 0B (0%))' ;;
    'compose --project-directory') cat "$s/compose-${3##*/}" 2>/dev/null ;;
    *) echo "stub dock: unexpected call: $*" >&2; return 1 ;;
  esac
}
digest_of() { printf 'sha256:%064d' 0 | tr 0 "$1"; }   # digest_of CHAR: a digest of 64 CHARs
d_old=$(digest_of a) d_new=$(digest_of b) d_caddy=$(digest_of c) d_pg=$(digest_of d)
d_pg_old=$(digest_of e) d_own=$(digest_of f) d_own_old=$(digest_of 9) d_echo=$(digest_of 1)
d_redis=$(digest_of 2)
umami=ghcr.io/umami-software/umami own=ghcr.io/nanu1605/jainav-infotech
df_said='docker df: Images 1GB (reclaimable 0B (0%))'
images_setup() {   # the two confs daily_images reads, an empty store and no calls yet
  mkdir -p "$APPS_DIR"
  printf '%s\n' PROJECT_DIR=/srv/jainav APP_COMPOSE_FILE=compose.prod.yml 'ENV_FILES=".env images.env"' \
    "REPO=$own" >"$APPS_DIR/jainav.conf"
  printf '%s\n' PROJECT_DIR=/srv/edge APP_COMPOSE_FILE=compose.yml ENV_FILES= \
    "CADDY_IMAGE=caddy:2.11.9-alpine@$d_caddy" >"$APPS_DIR/edge.conf"
  : >"$STUB_STATE/images"
  : >"$STUB_STATE/dock.log"
  # shellcheck disable=SC2034 # DIGEST is read by hostwatch's daily run
  DIGEST=()
}
compose_says() {   # compose_says DIR REF...: the images the compose file in /srv/DIR names
  local dir=$1
  shift
  printf '%s\n' "$@" >"$STUB_STATE/compose-$dir"
}
store() { printf '%s\n' "$@" >"$STUB_STATE/images"; }
expect_rm_calls() {   # expect_rm_calls [REF...]: the case's docker image rm calls, in order
  local want=''
  if [ "$#" -gt 0 ]; then want=$(printf 'image rm %s\n' "$@"); fi
  expect 'the image rm calls' "$want" "$(grep '^image rm ' "$STUB_STATE/dock.log" || true)"
}
expect_store() { expect 'what the store keeps' "$(printf '%s\n' "$@")" "$(cat "$STUB_STATE/images")"; }

start 'images: a pinned image no compose file names goes by its digest; pinned ones stay'
images_setup
compose_says jainav "$umami:3.5.1@$d_new" "docker.io/library/postgres:17-alpine@$d_pg" "$own:staging-abc1234"
compose_says edge "caddy:2.11.9-alpine@$d_caddy"
store "$umami|<none>|$d_old|1.36GB" "$umami|<none>|$d_new|1.4GB" "postgres|<none>|$d_pg|300MB" \
  "postgres|<none>|$d_pg_old|299MB" "caddy|<none>|$d_caddy|60MB" "$own|staging-abc1234|$d_own|500MB" \
  "$own|<none>|$d_own|500MB" "$own|<none>|$d_own_old|500MB"
daily_images >"$out" 2>&1
expect_rm_calls "$umami@$d_old" "postgres@$d_pg_old"
expect_said "images: dangling prune freed 0B; removed 2 unused: $umami@${d_old:0:19} (1.36GB), postgres@${d_pg_old:0:19} (299MB); $df_said"
expect_store "$umami|<none>|$d_new|1.4GB" "postgres|<none>|$d_pg|300MB" "caddy|<none>|$d_caddy|60MB" \
  "$own|staging-abc1234|$d_own|500MB" "$own|<none>|$d_own|500MB" "$own|<none>|$d_own_old|500MB"
expect_sent
finish

start 'images: a tag no compose file names goes with its digest; a named tag keeps its digest'
images_setup
compose_says jainav "postgres:17-alpine@$d_pg"
compose_says edge "caddy:2.11.9-alpine@$d_caddy"
store "traefik/whoami|v1.12.0|$d_echo|10MB" "traefik/whoami|<none>|$d_echo|10MB" \
  "postgres|17-alpine|$d_pg|300MB" "postgres|<none>|$d_pg|300MB" "redis|7|$d_redis|40MB"
daily_images >"$out" 2>&1
expect_rm_calls traefik/whoami:v1.12.0 "traefik/whoami@$d_echo" redis:7 "redis@$d_redis"
expect_said "images: dangling prune freed 0B; removed 2 unused: traefik/whoami:v1.12.0 (10MB), redis:7 (40MB); $df_said"
expect_store "postgres|17-alpine|$d_pg|300MB" "postgres|<none>|$d_pg|300MB"
finish

start 'images: a tag no compose file names stays while its digest is pinned or its name is named'
images_setup
# The edge's compose file names nothing here: CADDY_IMAGE alone keeps Caddy's digest.
compose_says jainav "postgres:17-alpine@$d_pg" redis:7
compose_says edge
store "postgres|17|$d_pg|300MB" "redis|7|$d_redis|40MB" "redis|<none>|$d_redis|40MB" \
  "caddy|<none>|$d_caddy|60MB"
daily_images >"$out" 2>&1
expect_rm_calls
expect_said "images: dangling prune freed 0B; removed 0 unused; $df_said"
expect_store "postgres|17|$d_pg|300MB" "redis|7|$d_redis|40MB" "redis|<none>|$d_redis|40MB" \
  "caddy|<none>|$d_caddy|60MB"
finish

start 'images: an image a container still uses stays, and is not counted'
images_setup
compose_says jainav "postgres:17-alpine@$d_pg"
compose_says edge "caddy:2.11.9-alpine@$d_caddy"
store "traefik/whoami|<none>|$d_echo|10MB"
echo "traefik/whoami@$d_echo" >"$STUB_STATE/in-use"
daily_images >"$out" 2>&1
expect_rm_calls "traefik/whoami@$d_echo"
expect_said "images: dangling prune freed 0B; removed 0 unused; $df_said"
expect_store "traefik/whoami|<none>|$d_echo|10MB"
finish

start 'images: a compose file that cannot be read removes nothing'
images_setup
compose_says edge "caddy:2.11.9-alpine@$d_caddy"
store "traefik/whoami|<none>|$d_echo|10MB"
daily_images >"$out" 2>&1
expect_rm_calls
expect_sent "sendMessage loud [server] images: could not list the images of jainav's compose file, so no unused image was removed"
expect_store "traefik/whoami|<none>|$d_echo|10MB"
finish

# check_cpu against the stand-in /proc/stat: each tick adds 100 jiffies, BUSY and STEAL of them as
# given and the rest idle, so a run's rates are those percents. A boot starts the counters again.
cpu_user=0 cpu_idle=0 cpu_steal=0
boot() { cpu_user=0 cpu_idle=0 cpu_steal=0; }
tick() {   # tick BUSY STEAL
  cpu_user=$((cpu_user + $1)) cpu_steal=$((cpu_steal + $2)) cpu_idle=$((cpu_idle + 100 - $1 - $2))
  printf 'cpu  %s 0 0 %s 0 0 0 %s 0 0\n' "$cpu_user" "$cpu_idle" "$cpu_steal" >"$PROC_STAT"
}
cpu_run() {   # cpu_run SECONDS BUSY STEAL: the run SECONDS after t0, after a tick of BUSY and STEAL
  next_run "$1"
  tick "$2" "$3"
  check_cpu >"$out" 2>&1
}
set_flag() {   # set_flag BUSY: a boot, then runs at 0, 300 and 600 s; the last two's steal sets it
  boot
  cpu_run 0 "$1" 2
  cpu_run 300 "$1" 20
  cpu_run 600 "$1" 20
}
# hostwatch check, whose two samples are 2 s apart: here the pause is a tick of BUSY and STEAL.
check_busy=0 check_steal=0
# shellcheck disable=SC2034 # MODE is read by check_cpu and judge
check_now() {   # check_now BUSY STEAL
  check_busy=$1 check_steal=$2
  MODE=check
  # shellcheck disable=SC2317,SC2329 # called by hostwatch's cpu_rates
  sleep() { tick "$check_busy" "$check_steal"; }
  tick 4 1
  check_cpu >"$out" 2>&1
  unset -f sleep
  MODE=run
}
flags() {   # the throttled flag in /run and its copy in the state: "set|absent set|absent"
  local f='absent' c='absent'
  if [ -e "$THROTTLED_FLAG" ]; then f='set'; fi
  if [ -e "$THROTTLED_COPY" ]; then c='set'; fi
  printf '%s %s\n' "$f" "$c"
}
both() { printf '%s\n' "$1" >"$THROTTLED_FLAG"; printf '%s\n' "$2" >"$THROTTLED_COPY"; }   # both FLAG COPY
expect_files() {   # expect_files FLAG COPY: what the flag and its copy hold ("absent": no file)
  local f got=''
  for f in "$THROTTLED_FLAG" "$THROTTLED_COPY"; do
    if [ -e "$f" ]; then got+=$(cat "$f")$'\n'; else got+=$'absent\n'; fi
  done
  expect 'the flag and its copy' "$1"$'\n'"$2" "${got%$'\n'}"
}
expect_lines() { expect_files "$1" "$1"; }   # expect_lines LINE: the flag and its copy both hold it
expect_busy_last() {   # expect_busy_last EPOCH|absent: what cpu-busy-last holds
  local got='absent'
  if [ -e "$BUSY_LAST" ]; then got=$(cat "$BUSY_LAST"); fi
  expect 'cpu-busy-last' "$1" "$got"
}
# keep FILE NAME: a hard link to FILE as it is now, if it is there. A rewrite in place changes the
# link too; a replacement leaves it as it was, as it leaves the file app-deploy may be reading.
keep() { if [ -e "$1" ]; then ln -f "$1" "$STUB_STATE/$2"; fi; }
same_file() { if [ "$1" -ef "$2" ]; then echo same; else echo replaced; fi; }   # same_file A B
# The alert for each cause: host_text, credits_text, unknown_text (no cause) and nofile_text (no
# file could be written) STEAL BUSY; the cpu check's after 30 minutes above 55%: cpu_text BUSY.
host_text() {
  echo "throttled: steal $1% while this server is busy $2% of all vCPUs, and it hasn't been above 55% for 30 minutes in the last 24 hours, so the host is short of CPU, not this server. If it lasts for hours, ask the provider. Staging deploys and restore tests still run, and are refused once this server stays above 55% for 30 minutes"
}
credits_text() {
  echo "throttled: steal $1% while this server is busy $2% of all vCPUs, and it was above 55% for 30 minutes less than 24 hours ago, so its CPU credits are likely spent. Stop busy staging work. Staging deploys are refused and no restore test may start until steal stays under 5% for 30 minutes or 24 hours pass without such load; production deploys still run"
}
unknown_text() {
  echo "throttled: steal $1% while this server is busy $2% of all vCPUs, and no cause is recorded yet (a flag from an older hostwatch has none), so staging deploys stay refused and no restore test may start until the next run records one"
}
nofile_text() {
  echo "throttled: steal $1% while this server is busy $2% of all vCPUs, but neither the flag nor its copy could be written (see the journal), so staging deploys are not refused and restore tests don't wait"
}
cpu_text() {
  echo "cpu: busy $1% of all vCPUs, above 55% for 30 minutes: close to the 60% the plan sustains, and CPU credits drain above it"
}
at() { command date -u -d "@$((t0 + $1))" +%FT%TZ; }   # at SECONDS: that run's time as the flag gives it
older='2026-12-10T07:55:04Z steal=11%'   # a flag an older hostwatch set: no cause
host="$(at 600) steal=20% cause=host"    # the lines of a flag the run 600 s after t0 sets
credits="$(at 600) steal=20% cause=credits"
# The older hostwatch's alert for that flag: always critical.
older_alert='throttled: steal 11% while this server is busy only 4% of all vCPUs, so the host is short of CPU, not this server. If it lasts for hours, ask the provider. Staging deploys are refused and no restore test may start until steal stays under 5% for 30 minutes; production deploys still run'

start 'throttled: two runs of high steal on a quiet server set the flag and its copy with cause=host, a warning sent once'
boot
cpu_run 0 4 2
cpu_run 300 4 20
expect 'the flag and its copy after one high run' 'absent absent' "$(flags)"
expect_sent
cpu_run 600 4 20
expect_lines "$host"
expect_sent "sendMessage loud [server] $(host_text 20 4)"
expect_state throttled "since=$((t0 + 600))" level=1
expect_busy_last absent
cpu_run 900 4 20
expect_sent
expect_state throttled "since=$((t0 + 600))" level=1
finish

start 'throttled: 30 minutes above 55% less than 24 hours before make it cause=credits, a critical alert'
echo $((t0 + 600 - 86399)) >"$BUSY_LAST"
set_flag 4
expect_lines "$credits"
expect_sent "sendMessage loud [server] CRITICAL $(credits_text 20 4)"
expect_state throttled level=2
finish

start 'throttled: 30 minutes above 55% 24 hours before or longer leave it cause=host'
echo $((t0 + 600 - 86400)) >"$BUSY_LAST"
set_flag 4
expect_lines "$host"
expect_sent "sendMessage loud [server] $(host_text 20 4)"
finish

start 'throttled: a cpu-busy-last in the future becomes the time of the next run with a rate, counts from there, and runs out 24 hours later'
echo $((t0 + 600 + 3600)) >"$BUSY_LAST"
set_flag 4
expect_busy_last $((t0 + 300))
expect_lines "$credits"
cpu_run $((300 + 86400)) 4 20   # a day on, after a gap: no rate
expect_busy_last $((t0 + 300))
cpu_run $((600 + 86400)) 4 20
expect_lines "$host"
finish

start 'throttled: a cpu-busy-last in the future that cannot be brought back still counts as recent'
echo $((t0 + 600 + 3600)) >"$BUSY_LAST"
mkdir "$BUSY_LAST.tmp"   # its temp file can't be written
set_flag 4
expect_said "hostwatch: could not write $BUSY_LAST"
expect_busy_last $((t0 + 4200))
expect_lines "$credits"
finish

start 'throttled: a cpu-busy-last of 12 digits counts: in the future, it becomes now, and cause=credits'
echo 999999999999 >"$BUSY_LAST"
set_flag 4
expect_busy_last $((t0 + 300))
expect_lines "$credits"
finish

start 'throttled: a cpu-busy-last of 13 digits counts as none, and is left as it is: cause=host'
echo 9999999999999 >"$BUSY_LAST"
set_flag 4
expect_busy_last 9999999999999
expect_lines "$host"
finish

start 'throttled: a cpu-busy-last that is not a number counts as none: cause=host'
echo "$((t0 + 300))s" >"$BUSY_LAST"
set_flag 4
expect_lines "$host"
finish

start 'cpu-busy-last: one run above 55%, or five, note nothing; the sixth in a row and the next do; 55% and a run without a rate never'
boot
cpu_run 0 70 0   # no rate
expect_busy_last absent
cpu_run 300 70 0
expect_busy_last absent
cpu_run 600 4 0
for s in 900 1200 1500 1800 2100; do cpu_run "$s" 70 0; done
expect_busy_last absent
expect_sent
cpu_run 2400 70 0
expect_busy_last $((t0 + 2400))
expect_sent "sendMessage loud [server] $(cpu_text 70)"
cpu_run 2700 70 0
expect_busy_last $((t0 + 2700))
cpu_run 3000 55 0
expect_busy_last $((t0 + 2700))
expect 'the flag and its copy' 'absent absent' "$(flags)"
finish

start 'throttled: 30 minutes at 55% are not above 55%: nothing is noted, and it is cause=host'
boot
for s in 0 300 600 900 1200 1500 1800; do cpu_run "$s" 55 2; done
cpu_run 2100 55 20
cpu_run 2400 55 20
expect_lines "$(at 2400) steal=20% cause=host"
expect_sent "sendMessage loud [server] $(host_text 20 55)"
expect_busy_last absent
finish

start 'throttled: host turns to credits at the sixth run above 55%, one with steal under 10% too, and back to host a day later, each sent at once'
set_flag 4
for s in 900 1200 1500 1800 2100; do cpu_run "$s" 70 20; done   # 25 minutes above 55%
expect_lines "$host"
expect_busy_last absent
expect_sent
keep "$THROTTLED_FLAG" flag-before
keep "$THROTTLED_COPY" copy-before
cpu_run 2400 70 7   # 30 minutes; steal between 5% and 10% neither sets nor clears it
expect_lines "$credits"
expect 'the flag before the run: replaced, not rewritten' "$host" "$(cat "$STUB_STATE/flag-before")"
expect 'the copy before the run: replaced, not rewritten' "$host" "$(cat "$STUB_STATE/copy-before")"
expect_busy_last $((t0 + 2400))
expect_sent "sendMessage loud [server] $(cpu_text 70)" "sendMessage loud [server] CRITICAL $(credits_text 7 70)"
expect_state throttled "since=$((t0 + 600))" level=2
keep "$THROTTLED_FLAG" flag-before
keep "$THROTTLED_COPY" copy-before
cpu_run 2700 70 20
expect_lines "$credits"
expect 'the flag, left alone when it is right' same "$(same_file "$THROTTLED_FLAG" "$STUB_STATE/flag-before")"
expect 'the copy, left alone when it is right' same "$(same_file "$THROTTLED_COPY" "$STUB_STATE/copy-before")"
expect_sent
# A day after those 30 minutes, with none since: the credits are back, and the alert goes on as a
# warning, sent at once, from the throttling's start.
echo $((t0 + 3000 - 86400)) >"$BUSY_LAST"
cpu_run 3000 4 20
expect_lines "$host"
expect_sent "sendMessage loud [server] still: $(host_text 20 4) (for 40 min)"
expect_state throttled "since=$((t0 + 600))" level=1
cpu_run 3300 4 20   # the warning isn't sent again; only the cpu alert, over since 3000, resolves
expect_sent 'sendMessage silent [server] resolved: cpu (clear after 15 min)'
expect_state throttled "since=$((t0 + 600))" level=1
finish

start 'throttled: setting the flag goes on with an alert still open from before, without starting it over'
boot
cpu_run 0 4 2
cpu_run 300 4 20
save_alert throttled $((t0 - 600)) $((t0 - 600)) 1 '' 2 "$(host_text 20 4)"   # its resolved line unsent
cpu_run 600 4 20
expect_lines "$host"
expect_sent
expect_state throttled "since=$((t0 - 600))" level=1 ok=0
finish

start 'throttled: a reboot keeps it and its cause, the run without a rate after it changes nothing else, and only 30 minutes of calm end it, cpu-busy-last kept'
echo $((t0 - 90000)) >"$BUSY_LAST"   # 30 minutes above 55%, more than a day ago
set_flag 4
rm -rf "$FLAG_DIR"   # a reboot empties /run and starts the counters again
boot
cpu_run 900 70 20    # the first run after the boot has no rate: busy or not, it records nothing
expect_lines "$host"
expect_busy_last $((t0 - 90000))
expect_sent
for s in 1200 1500 1800 2100 2400; do
  cpu_run "$s" 4 1
  expect "what reached Telegram at +${s}s" '' "$(cat "$STUB_STATE/curl.log")"
done
expect 'the flag and its copy after 25 minutes of calm' 'set set' "$(flags)"
expect_state throttled level=1 ok=0
cpu_run 2700 4 1
expect 'the flag and its copy after 30 minutes of calm' 'absent absent' "$(flags)"
expect_busy_last $((t0 - 90000))
expect_sent
cpu_run 3000 4 1
expect_sent 'sendMessage silent [server] resolved: throttled (clear after 40 min)'
expect_no_state throttled
finish

start 'throttled: a flag an older hostwatch set gets its copy, and its cause only from a run with a rate'
boot
install -d "$FLAG_DIR"
printf '%s\n' "$older" >"$THROTTLED_FLAG"
cpu_run 0 70 20   # the first run after a boot has no rate: no cause, even on a busy server
expect_lines "$older"
expect_sent
cpu_run 300 4 20
expect_lines "$older cause=host"
expect_sent "sendMessage loud [server] $(host_text 20 4)"
expect_state throttled level=1
finish

start 'throttled: after the install, an older flag'\''s open critical alert goes on as a warning, sent at once, and 30 minutes above 55% make it critical, sent at once'
boot
cpu_run 0 4 20   # the older hostwatch's last run leaves its sample, so the next run has a rate
install -d "$FLAG_DIR"
printf '%s\n' "$older" >"$THROTTLED_FLAG"
save_alert throttled $((t0 - 3600)) $((t0 - 3600)) 2 '' 0 "$older_alert"
cpu_run 300 4 20
expect_lines "$older cause=host"
expect_sent "sendMessage loud [server] still: $(host_text 20 4) (for 1 h 5 min)"
expect_state throttled "since=$((t0 - 3600))" level=1
for s in 600 900 1200 1500 1800; do cpu_run "$s" 70 20; done
expect_lines "$older cause=host"
expect_sent
cpu_run 2100 70 20
expect_lines "$older cause=credits"
expect_sent "sendMessage loud [server] $(cpu_text 70)" "sendMessage loud [server] CRITICAL $(credits_text 20 70)"
expect_state throttled "since=$((t0 - 3600))" level=2
finish

start 'throttled: an older flag gets cause=credits after 30 minutes above 55% less than a day ago'
boot
cpu_run 0 4 20
install -d "$FLAG_DIR"
printf '%s\n' "$older" >"$THROTTLED_FLAG"
echo $((t0 - 3600)) >"$BUSY_LAST"
cpu_run 300 4 20
expect_lines "$older cause=credits"
expect_sent "sendMessage loud [server] CRITICAL $(credits_text 20 4)"
finish

start 'throttled: a copy that differs from a right flag is written again'
boot
cpu_run 0 4 20
install -d "$FLAG_DIR"
both "$older cause=host" '2026-12-10T07:50:00Z steal=12% cause=host'
cpu_run 300 4 20
expect_lines "$older cause=host"
finish

start 'throttled: a line without its time and steal takes them from the other file, or from the run'
boot
cpu_run 0 4 20
install -d "$FLAG_DIR"
both '' "$older"
cpu_run 300 4 20
expect_lines "$older cause=host"
both 'cause=host' ''
cpu_run 600 4 20
expect_lines "$host"
finish

start 'throttled: a flag that cannot be written leaves its copy written, and the journal names the flag alone'
boot
cpu_run 0 4 2
cpu_run 300 4 20
install -d "$FLAG_DIR"
mkdir "$THROTTLED_FLAG.tmp"   # the flag's temp file can't be written
cpu_run 600 4 20
expect_files absent "$host"
expect_said "hostwatch: could not write cause=host to $THROTTLED_FLAG"
finish

start 'throttled: a copy that cannot be written leaves the flag written, and the journal names the copy alone'
boot
cpu_run 0 4 2
cpu_run 300 4 20
mkdir "$THROTTLED_COPY.tmp"   # the copy's temp file can't be written
cpu_run 600 4 20
expect_files "$host" absent
expect_said "hostwatch: could not write cause=host to $THROTTLED_COPY"
finish

start 'throttled: when neither file can be written, the alert says so: staging deploys are not refused'
boot
cpu_run 0 4 2
cpu_run 300 4 20
install -d "$FLAG_DIR"
mkdir "$THROTTLED_FLAG.tmp" "$THROTTLED_COPY.tmp"
cpu_run 600 4 20
expect 'the flag and its copy' 'absent absent' "$(flags)"
expect_said "hostwatch: could not write cause=host to $THROTTLED_FLAG $THROTTLED_COPY"
expect_sent "sendMessage loud [server] CRITICAL $(nofile_text 20 4)"
finish

start 'throttled: a directory at the flag fails its write, logged, and nothing goes inside it'
boot
cpu_run 0 4 20
install -d "$THROTTLED_FLAG"
printf '%s\n' "$older cause=host" >"$THROTTLED_COPY"
cpu_run 300 4 20
expect_said "hostwatch: could not write cause=host to $THROTTLED_FLAG"
expect 'what is inside the flag' '' "$(ls -A "$THROTTLED_FLAG")"
finish

start 'throttled: a directory at the flag'\''s temp file stops the copy from putting it back, logged, and nothing goes inside it'
boot
install -d "$THROTTLED_FLAG.tmp"
printf '%s\n' "$older cause=host" >"$THROTTLED_COPY"
cpu_run 0 4 20   # the first run after a boot: only the restore runs
expect_said "hostwatch: could not put $THROTTLED_FLAG back from $THROTTLED_COPY"
expect 'the flag and its copy' 'absent set' "$(flags)"
expect 'what is inside the temp file' '' "$(ls -A "$THROTTLED_FLAG.tmp")"
finish

start 'throttled: a flag that cannot be written at the turn from credits to host keeps the alert critical; once written, the alert goes on as a warning'
echo $((t0 + 600 - 3600)) >"$BUSY_LAST"   # 30 minutes above 55% an hour before
set_flag 4
expect_lines "$credits"
# A day after those 30 minutes the cause is host, but the flag's temp file is in the way.
echo $((t0 + 900 - 86400)) >"$BUSY_LAST"
mkdir "$THROTTLED_FLAG.tmp"
cpu_run 900 4 20
expect_files "$credits" "$host"
expect_said "hostwatch: could not write cause=host to $THROTTLED_FLAG"
expect_sent
expect_state throttled "since=$((t0 + 600))" level=2
rmdir "$THROTTLED_FLAG.tmp"
cpu_run 1200 4 20   # the stale flag beside a right copy is written again
expect_lines "$host"
expect_sent "sendMessage loud [server] still: $(host_text 20 4) (for 10 min)"
expect_state throttled "since=$((t0 + 600))" level=1
finish

start 'throttled: a change of cause is recorded in a calm run too; the alert goes on as a warning, and "resolved" counts from the start'
echo $((t0 + 900 - 86400)) >"$BUSY_LAST"   # credits until the run at 900
set_flag 4
expect_lines "$credits"
cpu_run 900 4 1   # steal 1%: calm
expect_lines "$host"
expect_sent "sendMessage loud [server] still: $(host_text 1 4) (for 5 min)"
expect_state throttled "since=$((t0 + 600))" level=1
for s in 1200 1500 1800 2100; do cpu_run "$s" 4 1; done
expect_sent
expect_lines "$host"
cpu_run 2400 4 1   # the sixth calm run in a row
expect 'the flag and its copy after 30 minutes of calm' 'absent absent' "$(flags)"
cpu_run 2700 4 1
expect_sent 'sendMessage silent [server] resolved: throttled (clear after 35 min)'
finish

start 'throttled: going on as a warning leaves every other alert as it is'
echo $((t0 + 900 - 86400)) >"$BUSY_LAST"
set_flag 4
save_alert cpu $((t0 - 600)) $((t0 - 300)) 2 '' 0 "$(cpu_text 70)"   # another critical alert, open
cpu_run 900 4 20
expect_state throttled level=1
expect_state cpu "since=$((t0 - 600))" "last=$((t0 - 300))" level=2 ok=1
finish

start 'throttled: when Telegram refused the "resolved" of a credits episode, a throttling by the host after it still sends its warning'
echo $((t0 + 3300 - 86400)) >"$BUSY_LAST"   # credits until the run at 3300
set_flag 4
expect_lines "$credits"
for s in 900 1200 1500 1800 2100 2400; do cpu_run "$s" 4 1; done   # 30 minutes of calm clear it
expect 'the flag and its copy after 30 minutes of calm' 'absent absent' "$(flags)"
curl_exits 22   # Telegram refuses the "resolved" that is due now
cpu_run 2700 4 1
cpu_run 3000 4 20
expect_state throttled level=2
curl_exits 0
cpu_run 3300 4 20   # steal sets the flag again, now by the host
expect_lines "$(at 3300) steal=20% cause=host"
expect_sent "sendMessage loud [server] still: $(host_text 20 4) (for 45 min)"
expect_state throttled level=1
finish

start 'throttled: hostwatch check reads cause=host and warns, and leaves a critical alert as it is'
boot
install -d "$FLAG_DIR"
both "$older cause=host" "$older cause=host"
save_alert throttled $((t0 - 600)) $((t0 - 300)) 2 '' 0 "$(credits_text 20 70)"
check_now 4 20
expect_said "WARN  $(host_text 20 4)"
expect_lines "$older cause=host"
expect_state throttled "since=$((t0 - 600))" "last=$((t0 - 300))" level=2
finish

start 'throttled: hostwatch check calls a flag it cannot read one without a cause, beside a copy that says host'
boot
install -d "$THROTTLED_FLAG"   # a directory
printf '%s\n' "$older cause=host" >"$THROTTLED_COPY"
check_now 4 20
expect_said "CRIT  $(unknown_text 20 4)"
finish

start 'throttled: hostwatch check reads cause=credits and writes nothing, even after 30 minutes above 55%'
boot
install -d "$FLAG_DIR"
both "$older cause=credits" "$older cause=credits"
echo $((t0 - 300)) >"$BUSY_LAST"
echo 6 >"$STATE_DIR/streaks/cpu-busy"   # the runs found 30 minutes above 55%
check_now 70 20
expect_said "CRIT  $(credits_text 20 70)"
expect_lines "$older cause=credits"
expect_busy_last $((t0 - 300))
finish

start 'throttled: hostwatch check counts the copy alone, as before the first run after a boot, and reads its cause'
boot
printf '%s\n' "$older cause=credits" >"$THROTTLED_COPY"
check_now 4 20
expect_said "CRIT  $(credits_text 20 4)"
expect 'the flag and its copy' 'absent set' "$(flags)"
finish

start 'throttled: hostwatch check says an older flag has no cause yet, and records none'
boot
printf '%s\n' "$older" >"$THROTTLED_COPY"
check_now 4 20
expect_said "CRIT  $(unknown_text 20 4)"
expect 'the flag and its copy' 'absent set' "$(flags)"
expect 'the copy' "$older" "$(cat "$THROTTLED_COPY")"
finish

start 'throttled: hostwatch check warns of high steal right now without a flag, and sets none'
boot
check_now 4 20
expect_said 'WARN  throttled: steal 20% right now; the flag is set after 2 runs above 10%'
expect 'the flag and its copy' 'absent absent' "$(flags)"
finish

start 'throttled: credits in either file is the cause; host needs both, each on its first line'
boot
install -d "$FLAG_DIR"
both "$older cause=credits" "$older cause=host"
check_now 4 20
expect_said "CRIT  $(credits_text 20 4)"
both "$older cause=host" "$older"
check_now 4 20
expect_said "CRIT  $(unknown_text 20 4)"
both "$older cause=host busy=4%" "$older cause=host"   # the cause must end the line
check_now 4 20
expect_said "CRIT  $(unknown_text 20 4)"
both "$older"$'\n'"$older cause=host" "$older cause=host"   # only the first line counts
check_now 4 20
expect_said "CRIT  $(unknown_text 20 4)"
finish

ended=1
printf '%s checks, %s failed\n' "$checks" "$failures"
[ "$failures" -eq 0 ]
