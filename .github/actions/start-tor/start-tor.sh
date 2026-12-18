#!/usr/bin/env bash
# Install and start Tor when this runner must reach a registry through the
# local SOCKS port. GitHub-hosted ubuntu-latest does not run Tor, and
# configure-registry-proxy only records the proxy URL.

trim() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  printf '%s' "$value"
}

# True when the URL's host ends in .onion. A trailing slash, port, userinfo,
# or query does not hide the host.
is_onion_url() {
  local url rest host
  url=$(trim "${1:-}")
  [ -n "$url" ] || return 1
  rest="$url"
  case "$url" in
    *://*) rest="${url#*://}" ;;
  esac
  rest="${rest%%/*}"
  rest="${rest%%\?*}"
  case "$rest" in
    *@*) rest="${rest##*@}" ;;
  esac
  case "$rest" in
    *:*) rest="${rest%%:*}" ;;
  esac
  host=$(printf '%s' "$rest" | tr '[:upper:]' '[:lower:]')
  host="${host%.}"
  case "$host" in
    *.onion) return 0 ;;
    *) return 1 ;;
  esac
}

write_proxy() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    printf 'proxy=%s\n' "$1" >> "$GITHUB_OUTPUT"
  fi
}

socks_port_ready() {
  if command -v python3 >/dev/null 2>&1; then
    python3 -c '
import socket, sys
try:
    connection = socket.create_connection(("127.0.0.1", 9050), 2)
except OSError:
    sys.exit(1)
try:
    connection.sendall(b"\x05\x01\x00")
    data = b""
    while len(data) < 2:
        chunk = connection.recv(2 - len(data))
        if not chunk:
            break
        data += chunk
finally:
    connection.close()
sys.exit(0 if data == b"\x05\x00" else 1)
'
    return
  fi
  timeout 2 bash -c 'echo >/dev/tcp/127.0.0.1/9050' >/dev/null 2>&1
}

# Tor buffers its notice file, so the log can lag the real bootstrap state by
# minutes. The control socket reports it immediately.
control_bootstrapped() {
  sudo python3 - <<'PY'
import binascii, socket, sys
try:
    cookie = open("/run/tor/control.authcookie", "rb").read()
    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    sock.settimeout(2)
    sock.connect("/run/tor/control")

    def command(text):
        sock.sendall(text.encode() + b"\r\n")
        data = b""
        while True:
            chunk = sock.recv(4096)
            if not chunk:
                break
            data += chunk
            lines = [line for line in data.split(b"\r\n") if line]
            if lines and len(lines[-1]) >= 4 and lines[-1][3:4] == b" ":
                return data.decode("utf-8", "replace")
        return data.decode("utf-8", "replace")

    auth = command("AUTHENTICATE " + binascii.hexlify(cookie).decode())
    if not auth.startswith("250"):
        sys.exit(1)
    phase = command("GETINFO status/bootstrap-phase")
    sock.sendall(b"QUIT\r\n")
    sock.close()
except OSError:
    sys.exit(1)
sys.exit(0 if "PROGRESS=100" in phase and "TAG=done" in phase else 1)
PY
}

bootstrap_seen() {
  if control_bootstrapped; then
    return 0
  fi
  if [ -f "$LOG" ] && sudo grep -q "Bootstrapped 100%" "$LOG"; then
    return 0
  fi
  if [ -n "${SINCE:-}" ] && [ -d /run/systemd/system ] && command -v journalctl >/dev/null 2>&1; then
    if sudo journalctl -u tor@default -u tor --since "$SINCE" --no-pager -o cat 2>/dev/null | grep -q "Bootstrapped 100%"; then
      return 0
    fi
  fi
  return 1
}

ensure_log_config() {
  local line='Log notice file /var/log/tor/notices.log'
  if ! sudo grep -qxF "$line" /etc/tor/torrc; then
    printf '\n%s\n' "$line" | sudo tee -a /etc/tor/torrc >/dev/null
  fi
  sudo install -d -o debian-tor -g debian-tor -m 02750 /var/log/tor
  sudo install -d -o debian-tor -g debian-tor -m 02755 /run/tor
  sudo touch "$LOG"
  sudo chown debian-tor:debian-tor "$LOG"
  sudo chmod 0640 "$LOG"
}

stop_tor() {
  if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
    sudo systemctl stop tor@default >/dev/null 2>&1 || true
  fi
  if pgrep -x tor >/dev/null 2>&1; then
    sudo pkill -x tor >/dev/null 2>&1 || true
    sleep 1
  fi
}

start_direct() {
  sudo install -d -o debian-tor -g debian-tor -m 02755 /run/tor
  # The distro unit passes --RunAsDaemon 0 because systemd supervises it.
  # Without systemd, daemonize so this step can wait on the SOCKS port.
  sudo tor \
    --defaults-torrc /usr/share/tor/tor-service-defaults-torrc \
    -f /etc/tor/torrc \
    --RunAsDaemon 1
}

reset_log() {
  sudo truncate -s 0 "$LOG"
}

launch_tor() {
  stop_tor
  reset_log
  SINCE=$(date '+%Y-%m-%d %H:%M:%S' -d '5 seconds ago')
  if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
    if sudo systemctl start tor@default; then
      return 0
    fi
    echo "systemctl did not start tor@default; starting tor directly."
    sudo systemctl status tor@default --no-pager || true
    stop_tor
    reset_log
    SINCE=$(date '+%Y-%m-%d %H:%M:%S' -d '5 seconds ago')
  fi
  start_direct
}

wait_until_ready() {
  local started=$SECONDS
  local deadline=$((SECONDS + 300))
  local port_up=0
  local bootstrapped=0
  local ticks=0
  while [ "$SECONDS" -lt "$deadline" ]; do
    if [ "$port_up" -ne 1 ] && socks_port_ready; then
      port_up=1
      echo "127.0.0.1:9050 is accepting SOCKS5 connections."
    fi
    if [ "$bootstrapped" -ne 1 ] && bootstrap_seen; then
      bootstrapped=1
      echo "Tor bootstrap is complete."
    fi
    if [ "$port_up" -eq 1 ] && [ "$bootstrapped" -eq 1 ]; then
      return 0
    fi
    ticks=$((ticks + 1))
    if [ $((ticks % 5)) -eq 0 ]; then
      echo "Waiting for Tor ($((SECONDS - started))s, port=${port_up}, bootstrapped=${bootstrapped})."
    fi
    sleep 2
  done
  echo "::error::Tor did not become ready on 127.0.0.1:9050 within 300s (port=${port_up}, bootstrapped=${bootstrapped})."
  sudo tail -n 80 "$LOG" 2>/dev/null || true
  if [ -d /run/systemd/system ] && command -v journalctl >/dev/null 2>&1; then
    sudo systemctl status tor@default --no-pager || true
    sudo journalctl -u tor@default -u tor --since "$SINCE" --no-pager -n 80 || true
  fi
  return 1
}

main() {
  local proxy onion url effective
  proxy=$(trim "${PROXY:-}")
  onion=0
  while IFS= read -r url || [ -n "${url:-}" ]; do
    if is_onion_url "$url"; then
      onion=1
      break
    fi
  done <<< "${REGISTRIES:-}"

  if [ -z "$proxy" ] && [ "$onion" -eq 0 ]; then
    echo "REGISTRY_PROXY is unset and no registry host ends in .onion; not starting Tor."
    write_proxy ""
    return 0
  fi

  effective="$proxy"
  if [ -z "$effective" ]; then
    effective="socks5h://127.0.0.1:9050"
    echo "A registry host ends in .onion and REGISTRY_PROXY is unset; start-cli will use ${effective}."
  else
    echo "REGISTRY_PROXY is set; starting Tor and waiting for 127.0.0.1:9050."
  fi

  export DEBIAN_FRONTEND=noninteractive
  sudo apt-get update -qq
  sudo apt-get install -y -qq tor
  if [ ! -f /usr/share/tor/tor-service-defaults-torrc ]; then
    echo "::error::The tor package did not install its default configuration."
    return 1
  fi

  LOG=/var/log/tor/notices.log
  ensure_log_config
  if ! verify_out=$(sudo tor --defaults-torrc /usr/share/tor/tor-service-defaults-torrc -f /etc/tor/torrc --verify-config 2>&1); then
    printf '%s\n' "$verify_out"
    echo "::error::Tor rejected the configuration in /etc/tor/torrc."
    return 1
  fi

  launch_tor
  wait_until_ready
  echo "Tor is ready. start-cli will use ${effective:-a direct connection}."
  write_proxy "$effective"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  set -euo pipefail
  main "$@"
fi
