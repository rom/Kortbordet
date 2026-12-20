#!/usr/bin/env bash
# Installs Kortbordet as a hardened systemd service.
#
# Usage: sudo scripts/install.sh [-b BINARY] [-p PORT] [-n] [-S] [-A]
#        sudo scripts/install.sh --uninstall
#   -b BINARY   server binary                       (default: ./bin/kortbordet, see 'make build')
#   -p PORT     port written into a new /etc/kortbordet/kortbordet.json (default: 8080)
#   -n          do not enable/start the service
#   -S          skip the SELinux module
#   -A          skip the AppArmor profile
#   -h          this help
#
# What it does:
#   * creates the system user and group "kortbordet"
#   * installs the binary to /usr/local/bin/kortbordet (root owned, 0755)
#   * creates /etc/kortbordet/kortbordet.json (if absent) from configs/kortbordet.json
#     with data-dir /var/lib/kortbordet and listen 127.0.0.1, plus /etc/kortbordet/tls
#   * creates /var/lib/kortbordet (kortbordet:kortbordet, 0700)
#   * installs deploy/systemd/* (service + certificate reload path unit)
#   * loads the SELinux module (SELinux enabled and policy devel files present)
#     or the AppArmor profile (AppArmor enabled)
#   * enables and starts kortbordet.service
# Configuration and data are kept on --uninstall.
set -euo pipefail

usage() { sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; }

root=$(cd "$(dirname "$0")/.." && pwd)
units=(kortbordet.service kortbordet-certs-reload.path kortbordet-certs-reload.service)

if [ "${1:-}" = "--uninstall" ]; then
  [ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
  systemctl disable --now kortbordet.service kortbordet-certs-reload.path 2>/dev/null || true
  for u in "${units[@]}"; do rm -f "/etc/systemd/system/$u"; done
  systemctl daemon-reload
  rm -f /usr/local/bin/kortbordet
  rm -rf /usr/local/share/doc/kortbordet
  if command -v semodule >/dev/null && grep -qw kortbordet < <(semodule -l 2>/dev/null); then semodule -r kortbordet || true; fi
  if [ -f /etc/apparmor.d/usr.local.bin.kortbordet ]; then
    apparmor_parser -R /etc/apparmor.d/usr.local.bin.kortbordet 2>/dev/null || true
    rm -f /etc/apparmor.d/usr.local.bin.kortbordet
  fi
  echo "Uninstalled. Configuration (/etc/kortbordet) and data (/var/lib/kortbordet) were kept."
  exit 0
fi

bin=$root/bin/kortbordet port=8080 start=1 selinux=1 apparmor=1
while getopts "b:p:nSAh" o; do
  case "$o" in
    b) bin=$OPTARG ;;
    p) port=$OPTARG ;;
    n) start=0 ;;
    S) selinux=0 ;;
    A) apparmor=0 ;;
    h) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
done
shift $((OPTIND - 1))
[ $# -eq 0 ] || { echo "unexpected argument: $1" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
[ -x "$bin" ] || { echo "binary $bin not found; run 'make build' first" >&2; exit 1; }
[[ "$port" =~ ^[0-9]+$ ]] && [ "$port" -ge 1 ] && [ "$port" -le 65535 ] || { echo "invalid port: $port" >&2; exit 1; }
command -v systemctl >/dev/null || { echo "systemd is required" >&2; exit 1; }

if ! getent group kortbordet >/dev/null; then groupadd --system kortbordet; fi
if ! id kortbordet >/dev/null 2>&1; then
  useradd --system --gid kortbordet --no-create-home --home-dir /var/lib/kortbordet \
    --shell "$(command -v nologin || echo /bin/false)" --comment "Kortbordet" kortbordet
  echo "created system user kortbordet"
fi

install -o root -g root -m 0755 "$bin" /usr/local/bin/kortbordet
install -d -o root -g root -m 0755 /usr/local/share/doc/kortbordet
for f in INSTALL.md SECURITY.md; do
  [ -f "$root/docs/$f" ] && install -m 0644 "$root/docs/$f" /usr/local/share/doc/kortbordet/
done

install -d -o root -g kortbordet -m 0750 /etc/kortbordet
install -d -o root -g kortbordet -m 0750 /etc/kortbordet/tls
install -d -o kortbordet -g kortbordet -m 0700 /var/lib/kortbordet
for f in /etc/kortbordet/tls/*.pem; do
  [ -e "$f" ] || continue
  chown root:kortbordet "$f"
  case "$f" in */ca.pem|*/fullchain.pem) chmod 0644 "$f" ;; *) chmod 0640 "$f" ;; esac
done
if [ ! -f /etc/kortbordet/kortbordet.json ]; then
  # the example config with production paths; TLS stays off until certificates exist
  /usr/local/bin/kortbordet -config "$root/configs/kortbordet.json" -data-dir /var/lib/kortbordet \
    -listen 127.0.0.1 -port "$port" -tls-cert "" -tls-key "" -http-redirect-port 0 -acme-webroot "" \
    -web-dir "" -print-config > /etc/kortbordet/kortbordet.json.new
  chown root:kortbordet /etc/kortbordet/kortbordet.json.new
  chmod 0640 /etc/kortbordet/kortbordet.json.new
  mv /etc/kortbordet/kortbordet.json.new /etc/kortbordet/kortbordet.json
  echo "created /etc/kortbordet/kortbordet.json"
fi
setpriv=()
command -v setpriv >/dev/null && setpriv=(setpriv --reuid=kortbordet --regid=kortbordet --init-groups --)
"${setpriv[@]}" /usr/local/bin/kortbordet -config /etc/kortbordet/kortbordet.json -check-config

for u in "${units[@]}"; do install -m 0644 "$root/deploy/systemd/$u" "/etc/systemd/system/$u"; done

if [ "$selinux" -eq 1 ] && command -v selinuxenabled >/dev/null && selinuxenabled; then
  if [ -f /usr/share/selinux/devel/Makefile ]; then
    "$root/deploy/selinux/build.sh" "$port"
  else
    echo "SELinux is enabled but selinux-policy-devel is missing; kortbordet runs without its own SELinux domain." >&2
  fi
elif [ "$apparmor" -eq 1 ] && [ -d /sys/kernel/security/apparmor ] && command -v apparmor_parser >/dev/null; then
  install -m 0644 "$root/deploy/apparmor/usr.local.bin.kortbordet" /etc/apparmor.d/usr.local.bin.kortbordet
  apparmor_parser -r /etc/apparmor.d/usr.local.bin.kortbordet
  echo "AppArmor profile loaded (kortbordet)"
fi

systemctl daemon-reload
if [ "$start" -eq 1 ]; then
  systemctl enable kortbordet.service
  systemctl restart kortbordet.service
  if [ -f /etc/kortbordet/tls/fullchain.pem ]; then systemctl enable --now kortbordet-certs-reload.path; fi
  systemctl --no-pager status kortbordet.service | head -5 || true
fi
cat <<MSG

Installed. Next steps:
  * edit /etc/kortbordet/kortbordet.json and: systemctl restart kortbordet
  * HTTPS: scripts/gen-selfsigned-cert.sh -o /etc/kortbordet/tls -g kortbordet
           or scripts/letsencrypt.sh -d your.host.name
  * security exposure report: systemd-analyze security kortbordet.service
  * logs: journalctl -u kortbordet -f
MSG
