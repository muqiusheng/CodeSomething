"""Run the account and landing browser checks using a disposable SQLite database and in-memory mailbox."""
import argparse
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import xml.etree.ElementTree as ET
from contextlib import ExitStack
from pathlib import Path

system = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--site", required=True, type=Path, help="production Vite build")
parser.add_argument("--output", required=True, type=Path)
parser.add_argument("--accounts-only", action="store_true")
args = parser.parse_args()
site, output = args.site.resolve(), args.output.resolve()
if not (site / "app.html").is_file():
    parser.error("--site must contain the built app.html")
output.mkdir(parents=True, exist_ok=True)
report = system / "backend/target/surefire-reports/TEST-dev.codesomething.PublicAccessTest.xml"
classpath = ET.parse(report).find(".//property[@name='java.class.path']").get("value")
java = Path(os.environ.get("CS_JAVA_HOME", os.environ.get("JAVA_HOME", ""))) / "bin/java"
ports = []
with ExitStack() as reservations:
    for _ in range(3):
        sock = reservations.enter_context(socket.socket())
        sock.bind(("127.0.0.1", 0))
        ports.append(sock.getsockname()[1])
backend_port, inbox_port, front_port = map(str, ports)
origin = "http://127.0.0.1:" + front_port
env = dict(os.environ, AGENT_BROWSER_ALLOWED_DOMAINS="127.0.0.1", CS_BACKEND_URL="http://127.0.0.1:" + backend_port, CS_FRONTEND_ORIGIN=origin,
           CS_LANDING_URL=origin, CS_LANDING_DEV_URL=origin, CS_LANDING_LOCAL_URL="",
           CS_QA_MAILBOX_URL="http://127.0.0.1:" + inbox_port,
           CS_QA_MAILBOX_KEY=secrets.token_urlsafe(32), CS_LANDING_TEST_ADMIN_PASSWORD="Initial-Admin-Password-92",
           CS_EMAIL_OUTPUT=str(output / "accounts"), CS_LANDING_OUTPUT=str(output / "landing"))
# Keep credentials and the mailbox private to the loopback fixture and its child tests.
def stop(proc):
    if proc.poll() is None:
        proc.stdin.close()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.terminate()
            proc.wait(timeout=10)


with tempfile.TemporaryDirectory(prefix="maqibu-email-") as fixture, ExitStack() as stack:
    def service(cmd, directory, log):
        handle = stack.enter_context((output / log).open("w", encoding="utf-8"))
        proc = subprocess.Popen(cmd, cwd=directory, env=env, stdout=handle, stderr=subprocess.STDOUT,
                                stdin=subprocess.PIPE, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        stack.callback(stop, proc)
        return proc

    backend = service([str(java), "-cp", classpath, "dev.codesomething.EmailBrowserFixture", fixture,
                       backend_port, inbox_port], system / "backend", "backend.log")
    frontend = service(["node", "node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1",
                        "--strictPort", "--port", front_port, "--outDir", str(site)], system / "frontend", "frontend.log")
    for _ in range(120):
        if backend.poll() is not None or frontend.poll() is not None:
            raise RuntimeError("Fixture stopped during startup, see service logs")
        try:
            with urllib.request.urlopen(origin + "/api/v1/auth/config", timeout=1) as response:
                if response.status == 200:
                    break
        except OSError:
            time.sleep(.5)
    else:
        raise RuntimeError("Fixture did not become ready")
    scripts = system / "frontend/tests/browser/archive"
    subprocess.run([sys.executable, str(scripts / "check-email-accounts.py")], env=env, check=True)
    if not args.accounts_only:
        subprocess.run(["node", str(scripts / "check-public-landing.mjs")], env=env, check=True)
