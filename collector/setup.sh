#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
if [[ $EUID == 0 ]]; then
  echo "Use the Hermes service account, not sudo." >&2
  exit 1
fi
lib="$HOME/.local/lib/ai-agent-space"
etc="$HOME/.config/ai-agent-space"
state="$HOME/.local/state/ai-agent-space"
unit="$HOME/.config/systemd/user/ai-agent-space.service"
chat_unit="$HOME/.config/systemd/user/ai-agent-space-chat.service"
usage_unit="$HOME/.config/systemd/user/ai-agent-space-usage"

case "${1:-}" in
  install|update)
    /usr/bin/python3 -B -c 'import sqlite3, sys, yaml, zoneinfo
if sys.version_info < (3,10) or sqlite3.sqlite_version_info < (3,35):
    sys.exit("Requires Python >= 3.10, SQLite >= 3.35, python3-yaml and tzdata")
zoneinfo.ZoneInfo("Europe/Amsterdam")'
    install -d -m 700 "$lib" "$etc" "$state"
    install -m 600 collector.py delivery.py meetings.py metadata.py office.py usage.py "$lib/"
    install -D -m 600 ai-agent-space.service "$unit"
    install -D -m 600 ai-agent-space-usage.service "$usage_unit.service"
    install -D -m 600 ai-agent-space-usage.timer "$usage_unit.timer"
    if [[ ! -e "$etc/config.ini" ]]; then
      install -m 600 config.example.ini "$etc/config.ini"
    fi
    systemctl --user daemon-reload
    if [[ $1 == update ]]; then
      systemctl --user try-restart ai-agent-space.service
    fi
    echo "Configuration: $etc/config.ini. See collector/README.md for the token, plugin and activation."
    ;;
  chat)
    [[ -f "$lib/delivery.py" && -f "$etc/config.ini" ]] || { echo "Install the collector first." >&2; exit 1; }
    install -m 600 chat_bridge.py "$lib/"
    install -D -m 600 ai-agent-space-chat.service "$chat_unit"
    systemctl --user daemon-reload
    echo "Chat bridge installed. Configure both keys and run --check before enabling it."
    ;;
  refresh-plugins)
    root="${2:-$HOME/.hermes}"
    [[ -d "$root" && ! -L "$root" && ! -L "$root/profiles" ]] || { echo "Check the Hermes home" >&2; exit 1; }
    count=0
    for home in "$root" "$root"/profiles/*; do
      [[ -f "$home/plugins/ai-agent-space/.space-managed" ]] || continue
      profile="${home##*/}"
      if [[ "$home" == "$root" ]]; then profile=default; fi
      bash setup.sh plugin "$profile" "$root"
      count=$((count + 1))
    done
    echo "Refreshed $count managed plugins; activation settings were not changed."
    ;;
  plugin)
    profile="${2:?Specify the canonical profile name, e.g. default}"
    [[ "$profile" =~ ^[a-z0-9][a-z0-9_-]{0,63}$ ]] || { echo "Invalid profile ID" >&2; exit 1; }
    root="${3:-$HOME/.hermes}"
    if [[ $profile != default ]]; then root="$root/profiles/$profile"; fi
    [[ -d "$root" && ! -L "$root" && ! -L "$root/plugins" ]] || { echo "Check the profile home" >&2; exit 1; }
    dest="$root/plugins/ai-agent-space"
    if [[ -L "$dest" || ( -e "$dest" && ! -f "$dest/.space-managed" ) ]]; then
      echo "Refusing to overwrite an unmanaged plugin: $dest" >&2
      exit 1
    fi
    install -d -m 700 "$dest"
    touch "$dest/.space-managed"
    for file in plugin.yaml __init__.py; do
      install -m 600 "ai-agent-space/$file" "$dest/$file.new"
      mv "$dest/$file.new" "$dest/$file"
    done
    echo "Plugin files installed. Enable explicitly for $profile and reload Hermes when safe."
    ;;
  remove)
    if [[ -f "$usage_unit.timer" ]]; then
      systemctl --user disable --now ai-agent-space-usage.timer
      systemctl --user stop ai-agent-space-usage.service
      rm -f -- "$usage_unit.timer" "$usage_unit.service" "$state/limits.json"
    fi
    if [[ -f "$chat_unit" ]]; then
      systemctl --user disable --now ai-agent-space-chat.service
      rm -- "$chat_unit"
      rm -f -- "$lib/chat_bridge.py"
      systemctl --user daemon-reload
    fi
    if [[ -f "$unit" ]]; then
      systemctl --user disable --now ai-agent-space.service
      rm -- "$unit"
      systemctl --user daemon-reload
    fi
    rm -f -- "$lib/collector.py" "$lib/delivery.py" "$lib/meetings.py" "$lib/metadata.py" "$lib/office.py" "$lib/usage.py"
    echo "Service removed. Remove each plugin separately. Config, token and spool retained."
    ;;
  *)
    echo "Usage: bash setup.sh install|update|chat|remove|plugin PROFILE [HERMES_ROOT]|refresh-plugins [HERMES_ROOT]" >&2
    exit 2
    ;;
esac
