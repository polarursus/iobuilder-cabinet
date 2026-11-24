#!/usr/bin/env bash
# IO Builder Cabinet page: prepares the Python environment, the vendored libraries
# and the 3D models (STEP files in cad/ converted to .glb with Node.js), then starts, stops
# or inspects the local server (serve.py) that serves wiring.html, the single page of the
# drawing set: drawing sheets, A4 schematic set, cabinet 3D view, lists and purchasing.
# cabinet3d.html and schematic.html only forward old links to its sections.
# Run it without arguments for the menu.
set -euo pipefail

ROOT="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}" 2>/dev/null || echo "${BASH_SOURCE[0]}")")" && pwd -P)"
SERVER="$ROOT/serve.py"
VENV="$ROOT/.venv"
REQ="$ROOT/requirements.txt"
RUN_DIR="$ROOT/.run"
PID_FILE="$RUN_DIR/server.pid"
LOG_FILE="$RUN_DIR/server.log"
PORT_FILE="$RUN_DIR/port"
HOST_FILE="$RUN_DIR/host"
LAST_FILE="$RUN_DIR/last-choice"
DEFAULT_PORT=8765
LOG_MAX_BYTES=1048576

# Libraries and stylesheets the page loads from vendor/: "path|url|sha256|name".
VENDOR=(
    "vendor/joint-4.0.4.min.js|https://cdn.jsdelivr.net/npm/@joint/core@4.0.4/dist/joint.min.js|46a4f16d99f6417dd4359eeaaaff926d61852a7df9c6c38606cd6d0d0b046df5|JointJS 4.0.4"
    "vendor/three-0.187.0/build/three.module.js|https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js|104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341|three.js r187 (module)"
    "vendor/three-0.187.0/build/three.core.js|https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.core.js|613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578|three.js r187 (core)"
    "vendor/three-0.187.0/examples/jsm/controls/OrbitControls.js|https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/controls/OrbitControls.js|e7fca2fe9e7670a828af9b28084669a5909445b7f36f1f26cee9bf8f2961c32c|three.js OrbitControls r187"
    "vendor/three-0.187.0/examples/jsm/renderers/CSS2DRenderer.js|https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/renderers/CSS2DRenderer.js|256abfc6ae1aa20eb83c10d7a0e26534527df65872e4d52da6354bee78288c34|three.js CSS2DRenderer r187"
    "vendor/three-0.187.0/examples/jsm/loaders/GLTFLoader.js|https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/GLTFLoader.js|532ac726e120039acbcd6cf54328c57acbf7b438176afaa6951257126d11bff1|three.js GLTFLoader r187"
    "vendor/three-0.187.0/examples/jsm/utils/BufferGeometryUtils.js|https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/utils/BufferGeometryUtils.js|7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7|three.js BufferGeometryUtils r187"
    "vendor/three-0.187.0/examples/jsm/utils/SkeletonUtils.js|https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/utils/SkeletonUtils.js|b1632a703206c3d830de9fcbe515696770d04b71a15ee6b50afa6d2c3298c86f|three.js SkeletonUtils r187"
    "vendor/occt-import-js-0.0.23/occt-import-js.js|https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.js|3fb44ce11d00611f9b3f3c5775d520ebab48930c1f08279b7b1316f05f0d3379|occt-import-js 0.0.23 (STEP reader)"
    "vendor/occt-import-js-0.0.23/occt-import-js.wasm|https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.wasm|33391fc9d94ea5c869a6718488bf0a9a464222bac9bdc764dfe1690cef281952|occt-import-js 0.0.23 (WebAssembly)"
    "vendor/tabulator-6.4.0/tabulator.min.js|https://cdnjs.cloudflare.com/ajax/libs/tabulator/6.4.0/js/tabulator.min.js|86df9b98a7cde1098d8cbc0f1916b6989971507984299bc0b4d289a63ed520a0|Tabulator 6.4.0 (table engine)"
    "vendor/tabulator-6.4.0/tabulator.min.css|https://cdnjs.cloudflare.com/ajax/libs/tabulator/6.4.0/css/tabulator.min.css|93ab046ce80d8c1933b06b30d530b5835796047aff2e057a1ec458287ba5515b|Tabulator 6.4.0 (stylesheet)"
)
CONVERTER="$ROOT/tools/step-to-glb.js"

info()  { echo -e "\033[1;34m==>\033[0m $*"; }
ok()    { echo -e "\033[1;32m ok \033[0m $*"; }
warn()  { echo -e "\033[1;33mWARN:\033[0m $*"; }
error() { echo -e "\033[1;31mERROR:\033[0m $*" >&2; exit 1; }

confirm() {
    local answer
    read -rp "$1 [y/N]: " answer || return 1
    [[ "$answer" == [yY] || "$answer" == [yY][eE][sS] ]]
}

usage() {
    cat <<EOF
Usage: ${0##*/}            interactive menu (normal use)
       ${0##*/} --start    prepare, start in the background and open the browser
       ${0##*/} --run      prepare and run in this terminal
       ${0##*/} --stop     stop the background server
       ${0##*/} --status   show server and state file status
       ${0##*/} --setup    only prepare the Python environment, libraries and 3D models
EOF
}

ACTION=""
while [[ $# -gt 0 ]]; do
    case "$1" in
        --start)  ACTION=start ;;
        --run)    ACTION=run ;;
        --stop)   ACTION=stop ;;
        --status) ACTION=status ;;
        --setup)  ACTION=setup ;;
        -h|--help) usage; exit 0 ;;
        *) usage >&2; error "Unknown argument: $1" ;;
    esac
    shift
done

mkdir -p "$RUN_DIR"

PORT="$DEFAULT_PORT"
if [[ -f "$PORT_FILE" ]]; then
    saved_port=$(<"$PORT_FILE")
    [[ "$saved_port" =~ ^[0-9]+$ ]] && PORT="$saved_port"
fi
url() { echo "http://127.0.0.1:$PORT/wiring.html"; }

# Network access: 127.0.0.1 (this computer only, default) or 0.0.0.0 (every network interface).
BIND="127.0.0.1"
[[ -f "$HOST_FILE" && "$(<"$HOST_FILE")" == "0.0.0.0" ]] && BIND="0.0.0.0"

# LAN addresses of this computer, without container and VM bridges.
lan_urls() {
    command -v ip &>/dev/null || return 0
    ip -4 -o addr show scope global 2>/dev/null \
        | awk '$2 !~ /^(docker|br-|virbr|veth)/ { split($4, a, "/"); print a[1] }' \
        | while read -r addr; do echo "http://$addr:$PORT/wiring.html"; done
}

network_text() {
    local text live
    if [[ "$BIND" == "0.0.0.0" ]]; then
        text="LAN: $(lan_urls | paste -sd ' ' -)"
    else
        text="this computer only"
    fi
    # A running server keeps the binding it was started with until it is restarted.
    if command -v ss &>/dev/null; then
        live=$(ss -ltnH "sport = :$PORT" 2>/dev/null | awk '{ sub(/:[0-9]+$/, "", $4); print $4; exit }')
        if [[ -n "$live" && "$live" != "$BIND" ]]; then
            text="$text (the running server still listens on $live until it is restarted)"
        fi
    fi
    echo "$text"
}

# ---------------------------------------------------------------------------
# Python
# ---------------------------------------------------------------------------

PY=""
SYS_PY=""

py_ok() {
    "$1" -I -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' &>/dev/null
}

file_sha256() {
    if command -v sha256sum &>/dev/null; then
        sha256sum "$1" | cut -d' ' -f1
    else
        shasum -a 256 "$1" | cut -d' ' -f1
    fi
}

find_system_python() {
    local c
    for c in python3 python; do
        if command -v "$c" &>/dev/null && py_ok "$c"; then
            SYS_PY="$(command -v "$c")"
            return
        fi
    done
    error "Python 3.8 or newer not found. Install it first (Ubuntu: sudo apt install python3)."
}

needs_packages() {
    [[ -f "$REQ" ]] && grep -qvE '^[[:space:]]*(#|$)' "$REQ"
}

# Debian and Ubuntu ship venv without ensurepip unless the pythonX.Y-venv package is installed.
install_venv_support() {
    "$SYS_PY" -I -c 'import ensurepip' &>/dev/null && return 1
    command -v apt-get &>/dev/null || return 1
    local pkg
    pkg="python$("$SYS_PY" -c 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")')-venv"
    warn "Python cannot create environments here; the system package $pkg is missing."
    confirm "Install $pkg with sudo apt-get now?" || return 1
    sudo apt-get install -y "$pkg" || sudo apt-get install -y python3-venv
}

create_venv() {
    local fresh=1
    [[ -e "$VENV" ]] && fresh=0
    if "$SYS_PY" -m venv --clear "$VENV" &>"$RUN_DIR/venv.log"; then
        rm -f "$RUN_DIR/venv.log"
        return 0
    fi
    # A failed first attempt leaves a half-built folder that only this script created.
    [[ $fresh -eq 1 && "$VENV" == "$ROOT/.venv" ]] && rm -rf "$VENV"
    return 1
}

# Uses .venv when it is ready, without creating anything.
current_python() {
    if [[ -x "$VENV/bin/python" ]] && py_ok "$VENV/bin/python"; then
        PY="$VENV/bin/python"
    fi
}

ensure_python() {
    find_system_python
    current_python
    if [[ -z "$PY" ]]; then
        if [[ -e "$VENV" ]]; then
            info "Python environment in .venv no longer runs (Python was probably upgraded); recreating it"
        else
            info "Creating the Python environment in .venv"
        fi
        if create_venv || { install_venv_support && create_venv; }; then
            PY="$VENV/bin/python"
            ok "Python environment ready ($("$PY" --version 2>&1))"
        elif needs_packages; then
            error "Could not create the Python environment, details in $RUN_DIR/venv.log"
        else
            PY="$SYS_PY"
            warn "Could not create .venv (details in .run/venv.log); using the system Python, which is enough because serve.py needs no extra packages"
        fi
    fi
    install_packages
}

install_packages() {
    if ! needs_packages; then
        return
    fi
    [[ "$PY" == "$VENV/bin/python" ]] || error "requirements.txt lists packages but there is no .venv to install them into"
    local stamp="$VENV/.requirements.sha256" sum
    sum="$(file_sha256 "$REQ") $("$PY" -I -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
    [[ -f "$stamp" && "$(<"$stamp")" == "$sum" ]] && return
    info "Installing Python packages from requirements.txt"
    "$PY" -m pip install --disable-pip-version-check -q -r "$REQ" || error "Package installation failed"
    echo "$sum" > "$stamp"
    ok "Python packages installed"
}

# ---------------------------------------------------------------------------
# Vendored JavaScript library (the page loads it from vendor/, never from the network)
# ---------------------------------------------------------------------------

download() {
    if command -v curl &>/dev/null; then
        curl -fsSL --retry 2 -o "$2" "$1"
    else
        "$SYS_PY" -I -c 'import sys, urllib.request; urllib.request.urlretrieve(sys.argv[1], sys.argv[2])' "$1" "$2"
    fi
}

ensure_vendor_file() {
    local file="$ROOT/$1" url="$2" sum="$3" name="$4" tmp
    if [[ -f "$file" ]]; then
        [[ "$(file_sha256 "$file")" == "$sum" ]] && return
        warn "$1 differs from the $name release the page was built with."
        confirm "Replace it with the original release file?" || { warn "Keeping the modified file"; return; }
    else
        info "Downloading $name into ${1%/*}/"
    fi
    mkdir -p "$(dirname "$file")"
    tmp=$(mktemp "$RUN_DIR/vendor.XXXXXX")
    if ! download "$url" "$tmp"; then
        rm -f "$tmp"
        error "Download failed: $url"
    fi
    if [[ "$(file_sha256 "$tmp")" != "$sum" ]]; then
        rm -f "$tmp"
        error "The downloaded $name does not match the expected checksum; nothing was changed"
    fi
    chmod 644 "$tmp"
    mv "$tmp" "$file"
    ok "$name in place"
}

ensure_vendor() {
    local entry path url sum name
    for entry in "${VENDOR[@]}"; do
        IFS='|' read -r path url sum name <<< "$entry"
        ensure_vendor_file "$path" "$url" "$sum" "$name"
    done
}

# STEP / IGES files in cad/ become .glb for the 3D view; the converter skips files that
# did not change. Without Node.js the 3D view keeps its boxes.
ensure_models() {
    [[ -d "$ROOT/cad" ]] || return 0
    if ! command -v node &>/dev/null; then
        warn "Node.js not found: the 3D view shows boxes only (install nodejs to convert cad/*.step)"
        return 0
    fi
    info "Checking 3D models in cad/"
    node "$CONVERTER" | sed 's/^/     /' || warn "Some STEP files could not be converted; they stay boxes in the 3D view"
}

prepare() {
    ensure_python
    ensure_vendor
    ensure_models
}

# ---------------------------------------------------------------------------
# Server process
# ---------------------------------------------------------------------------

# Prints ours (this folder's server), wiring (a wiring server of another or unknown folder),
# free (nothing listens) or other (anything else, including a probe that failed).
probe() {
    "${PY:-$SYS_PY}" -I - "$PORT" "$ROOT" <<'EOF' 2>/dev/null || true
import json, os, sys, urllib.error, urllib.parse, urllib.request
port, root = sys.argv[1], sys.argv[2]
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

def verdict(headers, shaped):
    if not shaped:
        return "other"
    served = headers.get("X-Wiring-Root")
    if served and os.path.realpath(urllib.parse.unquote(served)) == os.path.realpath(root):
        return "ours"
    return "wiring"

try:
    with opener.open(f"http://127.0.0.1:{port}/api/state", timeout=2) as r:
        doc = json.load(r)
        print(verdict(r.headers, isinstance(doc, dict) and "rev" in doc and "state" in doc))
except urllib.error.HTTPError as e:
    try:
        err = str(json.load(e).get("error", ""))
    except Exception:
        err = ""
    print(verdict(e.headers, e.code == 500 and err.startswith("state file")))
except urllib.error.URLError as e:
    print("free" if isinstance(e.reason, ConnectionRefusedError) else "other")
except Exception:
    print("other")
EOF
}

# Like probe, but a wiring server whose process runs this folder's serve.py counts as ours
# (a server started before serve.py sent its folder).
port_state() {
    local state
    state=$(probe)
    [[ "$state" == wiring ]] && is_our_pid "$(listener_pid)" && state=ours
    echo "${state:-other}"
}

process_args() { ps -ww -p "$1" -o args= 2>/dev/null || true; }

# True when the process runs this folder's serve.py, however the path was written.
is_our_pid() {
    [[ "$1" =~ ^[0-9]+$ ]] || return 1
    if [[ -r "/proc/$1/cmdline" ]]; then
        local cwd arg
        cwd=$(readlink "/proc/$1/cwd" 2>/dev/null || true)
        while IFS= read -r -d '' arg; do
            [[ "$arg" == *serve.py ]] || continue
            [[ "$arg" == /* ]] || arg="$cwd/$arg"
            [[ "$(realpath -m -- "$arg" 2>/dev/null)" == "$SERVER" ]] && return 0
        done < "/proc/$1/cmdline"
        return 1
    fi
    [[ "$(process_args "$1")" == *"$SERVER"* ]]
}

listener_pid() {
    local pid=""
    if command -v ss &>/dev/null; then
        pid=$(ss -ltnpH "sport = :$PORT" 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)
    fi
    if [[ -z "$pid" ]] && command -v lsof &>/dev/null; then
        pid=$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | head -1 || true)
    fi
    echo "$pid"
}

# PID of the running server of this folder, or empty.
server_pid() {
    local pid=""
    [[ -f "$PID_FILE" ]] && pid=$(<"$PID_FILE")
    if is_our_pid "$pid"; then
        echo "$pid"
        return
    fi
    rm -f "$PID_FILE"
    pid=$(listener_pid)
    is_our_pid "$pid" && echo "$pid"
    return 0
}

open_browser() {
    local target
    target=$(url)
    if [[ "$(uname -s)" == "Darwin" ]] && command -v open &>/dev/null; then
        open "$target"
    elif command -v xdg-open &>/dev/null && [[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]]; then
        xdg-open "$target" &>/dev/null &
    else
        info "Open in a browser: $target"
        return
    fi
    ok "Opened $target"
}

choose_other_port() {
    local holder pid suggestion=$((PORT + 1)) answer what="another program"
    [[ "$1" == wiring ]] && what="the wiring server of another folder"
    pid=$(listener_pid)
    holder=${pid:+ (PID $pid: $(process_args "$pid"))}
    warn "Port $PORT is used by $what$holder."
    read -rp "Port to use instead [$suggestion]: " answer || exit 1
    answer="${answer:-$suggestion}"
    [[ "$answer" =~ ^[0-9]+$ && "$answer" -ge 1024 && "$answer" -le 65535 ]] || error "Invalid port: $answer"
    PORT="$answer"
    echo "$PORT" > "$PORT_FILE"
    info "Using port $PORT from now on. View settings and unsaved browser drafts are kept per address, so they start empty there; the shared data in the state files under data/ is the same."
}

# Returns 0 when the port is free for a new server, 1 when this folder's server answers there.
claim_port() {
    local pid state
    while :; do
        state=$(port_state)
        pid=$(server_pid)
        if [[ -n "$pid" && "$state" != ours ]]; then
            error "This folder's server (PID $pid) does not answer on port $PORT. If it was suspended with Ctrl+Z, resume it with fg; otherwise stop it with menu 3."
        fi
        case "$state" in
            ours) return 1 ;;
            free) return 0 ;;
            *) choose_other_port "$state" ;;
        esac
    done
}

rotate_log() {
    if [[ -f "$LOG_FILE" ]] && (( $(wc -c < "$LOG_FILE") > LOG_MAX_BYTES )); then
        mv -f "$LOG_FILE" "$LOG_FILE.1"
    fi
}

wait_ready() {
    local pid="$1" i
    for ((i = 0; i < 50; i++)); do
        case "$(port_state)" in
            ours) return 0 ;;
            wiring|other) return 1 ;;
        esac
        [[ -n "$pid" ]] && ! kill -0 "$pid" 2>/dev/null && return 1
        sleep 0.2
    done
    return 1
}

start_background() {
    prepare
    if ! claim_port; then
        local pid
        pid=$(server_pid)
        ok "Already running${pid:+ (PID $pid)}"
        open_browser
        return
    fi
    rotate_log
    info "Starting the server on port $PORT"
    WIRING_PORT="$PORT" WIRING_HOST="$BIND" PYTHONUNBUFFERED=1 nohup "$PY" "$SERVER" >>"$LOG_FILE" 2>&1 </dev/null &
    local pid=$!
    echo "$pid" > "$PID_FILE"
    if ! wait_ready "$pid"; then
        rm -f "$PID_FILE"
        kill "$pid" 2>/dev/null || true
        echo "--- last lines of $LOG_FILE ---"
        tail -n 15 "$LOG_FILE" 2>/dev/null || true
        error "The server did not start"
    fi
    ok "Server running (PID $pid), log: .run/server.log"
    open_browser
}

run_foreground() {
    prepare
    if ! claim_port; then
        local pid
        pid=$(server_pid)
        warn "The server already runs in the background${pid:+ (PID $pid)}; stop it first (menu 3) to run it here."
        open_browser
        return
    fi
    ( wait_ready "" && open_browser ) &
    info "Running in this terminal; Ctrl+C stops it"
    WIRING_PORT="$PORT" WIRING_HOST="$BIND" exec "$PY" "$SERVER"
}

stop_server() {
    local pid i
    pid=$(server_pid)
    if [[ -z "$pid" ]]; then
        if [[ "$(port_state)" == wiring ]]; then
            pid=$(listener_pid)
            warn "The wiring server on port $PORT belongs to another folder${pid:+: $(process_args "$pid")}."
            [[ -n "$pid" ]] && confirm "Stop it anyway?" || return 0
        else
            ok "The server is not running"
            return
        fi
    fi
    info "Stopping the server (PID $pid)"
    kill -TERM "$pid" 2>/dev/null || true
    kill -CONT "$pid" 2>/dev/null || true
    for ((i = 0; i < 50; i++)); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.1
    done
    if kill -0 "$pid" 2>/dev/null; then
        warn "The server did not stop within 5 seconds."
        confirm "Force it to stop?" || { warn "Not stopped; PID $pid is still running"; return 1; }
        kill -KILL "$pid" 2>/dev/null || true
    fi
    rm -f "$PID_FILE"
    ok "Stopped"
}

show_status() {
    find_system_python
    current_python
    local pid state
    pid=$(server_pid)
    state=$(port_state)
    echo
    if [[ -n "$pid" ]]; then
        echo "  Server:      running, PID $pid, $(url)"
    elif [[ "$state" == ours ]]; then
        echo "  Server:      running, $(url)"
    elif [[ "$state" == wiring ]]; then
        echo "  Server:      not running; the wiring server of another folder answers on $(url)"
    elif [[ "$state" == other ]]; then
        echo "  Server:      not running; port $PORT is taken by another program"
    else
        echo "  Server:      not running"
    fi
    echo "  Network:     $(network_text)"
    if [[ -n "$PY" ]]; then
        echo "  Python:      .venv ($("$PY" --version 2>&1))"
    else
        echo "  Python:      .venv not prepared yet (menu 5); system $("$SYS_PY" --version 2>&1)"
    fi
    "${PY:-$SYS_PY}" -I - "$ROOT" <<'EOF' || warn "Could not read the state file details"
import json, os, sys
root = sys.argv[1]
# The project list as serve.py reads it: the strict JSON object of projects/registry.js.
with open(os.path.join(root, "projects", "registry.js"), encoding="utf-8") as f:
    text = f.read()
start = text.index("{", text.index("Wiring.projectRegistry"))
registry = json.loads(text[start:text.rindex("}") + 1])
for entry in registry.get("projects", []):
    rel = entry.get("stateDir") or os.path.join("data", "projects", entry["id"])
    state_file = os.path.join(root, rel, "state.json")
    backup_dir = os.path.join(root, rel, "backups")
    shown = os.path.join(rel, "state.json")
    print(f"  Project:     {entry['id']}")
    if not os.path.exists(state_file):
        print("  State file:  not created yet (written on the first save)")
    else:
        try:
            with open(state_file, encoding="utf-8") as f:
                doc = json.load(f)
            if not isinstance(doc, dict) or not isinstance(doc.get("rev"), int) or not isinstance(doc.get("state"), dict):
                raise ValueError("expected an object with integer 'rev' and object 'state'")
            print(f"  State file:  {shown}, revision {doc['rev']}, saved {doc.get('savedAt') or 'unknown'}")
        except Exception as exc:
            print(f"  State file:  {shown} is NOT readable ({exc})")
    try:
        backups = sorted(n for n in os.listdir(backup_dir) if n.endswith(".json")) if os.path.isdir(backup_dir) else []
    except OSError:
        backups = []
    print(f"  Backups:     {len(backups)} in {os.path.join(rel, 'backups')}" + (f", newest {backups[-1]}" if backups else ""))
EOF
    [[ -f "$LOG_FILE" ]] && echo "  Log:         .run/server.log"
    echo
}

# ---------------------------------------------------------------------------
# Entry
# ---------------------------------------------------------------------------

# Switches between this computer only and LAN access; a running server is restarted on request.
toggle_network() {
    if [[ "$BIND" == "0.0.0.0" ]]; then
        BIND="127.0.0.1"
    else
        warn "On the LAN anyone who can reach this computer can open the drawing and change its data; there is no password."
        confirm "Allow access from the LAN?" || return 0
        BIND="0.0.0.0"
    fi
    echo "$BIND" > "$HOST_FILE"
    ok "Network access: $(network_text)"
    if [[ "$BIND" == "0.0.0.0" ]] && grep -qs '^ENABLED=yes' /etc/ufw/ufw.conf; then
        info "The ufw firewall is active. To let other computers in, run once: sudo ufw allow $PORT/tcp"
    fi
    if [[ -n "$(server_pid)" ]]; then
        confirm "Restart the server now so the change takes effect?" || { info "The change takes effect at the next start."; return 0; }
        stop_server
        start_background
    fi
}

run_action() {
    case "$1" in
        start)  start_background ;;
        run)    run_foreground ;;
        stop)   stop_server ;;
        status) show_status ;;
        setup)  prepare; ok "Environment ready; start it with menu 1" ;;
        network) toggle_network ;;
    esac
}

if [[ -n "$ACTION" ]]; then
    [[ "$ACTION" == stop ]] && find_system_python
    run_action "$ACTION"
    exit 0
fi

find_system_python
ACTIONS=(start run stop status setup network)
DEFAULT_CHOICE=1
if [[ -f "$LAST_FILE" ]]; then
    last=$(<"$LAST_FILE")
    [[ "$last" =~ ^[1-5]$ ]] && DEFAULT_CHOICE=$last
fi

while :; do
    running=$(server_pid)
    [[ -z "$running" && "$(port_state)" == ours ]] && running="unknown"
    echo
    echo -e "\033[1m==> IO Builder Cabinet\033[0m  $(url)"
    echo "    Network: $(network_text)"
    if [[ -n "$running" ]]; then
        echo "    Server is running (PID $running)"
        echo "  1) Open in the browser"
    else
        echo "    Server is not running"
        echo "  1) Start in the background and open the browser"
    fi
    echo "  2) Run in this terminal (Ctrl+C stops it)"
    echo "  3) Stop the server"
    echo "  4) Status"
    echo "  5) Prepare the environment only (Python, libraries, 3D models)"
    if [[ "$BIND" == "0.0.0.0" ]]; then
        echo "  6) Network access: switch to this computer only"
    else
        echo "  6) Network access: allow the LAN"
    fi
    echo "  0) Quit"
    read -rp "Choice [$DEFAULT_CHOICE]: " choice || exit 0
    choice="${choice:-$DEFAULT_CHOICE}"
    [[ "$choice" == 0 ]] && exit 0
    [[ "$choice" =~ ^[1-6]$ ]] || { warn "Invalid choice: $choice"; continue; }
    # Status, stop and the network switch are one-off; the remembered default stays on what is
    # run regularly.
    if [[ "$choice" != 3 && "$choice" != 4 && "$choice" != 6 ]]; then
        echo "$choice" > "$LAST_FILE"
        DEFAULT_CHOICE=$choice
    fi
    run_action "${ACTIONS[$((choice - 1))]}"
    [[ "$choice" == 4 || "$choice" == 6 ]] || exit 0
done
