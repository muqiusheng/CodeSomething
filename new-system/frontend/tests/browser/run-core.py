"""Build and run the browser smoke suite against disposable loopback services."""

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

from smoke_core import run


SYSTEM = Path(__file__).resolve().parents[3]
FRONTEND = SYSTEM / "frontend"
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def reserve_ports():
    with ExitStack() as stack:
        sockets = [stack.enter_context(socket.socket()) for _ in range(3)]
        for sock in sockets:
            sock.bind(("127.0.0.1", 0))
        return [sock.getsockname()[1] for sock in sockets]


def stop(process):
    if process.stdin:
        process.stdin.close()
    if process.poll() is None:
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=10)


def start(stack, command, directory, env, log):
    with log.open("wb") as output:
        process = subprocess.Popen(
            command, cwd=directory, env=env, stdin=subprocess.PIPE,
            stdout=output, stderr=subprocess.STDOUT, creationflags=HIDDEN,
        )
    stack.callback(stop, process)
    return process


def wait_for_services(origin, mailbox, processes):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(160):
        if any(process.poll() is not None for process in processes):
            raise RuntimeError("A browser smoke service stopped during startup.")
        try:
            with opener.open(origin + "/api/v1/auth/config", timeout=1) as response:
                if response.status != 200:
                    continue
            # The mailbox becomes available after the fixture has created its test data.
            with opener.open(mailbox + "/mail/", timeout=1):
                pass
        except urllib.error.HTTPError as exc:
            if exc.url == mailbox + "/mail/" and exc.code == 403:
                return
        except OSError:
            pass
        time.sleep(.5)
    raise RuntimeError("Browser smoke services did not become ready.")


def run_viewport(work, site, vite, java, classpath, env, width, height):
    work.mkdir()
    backend_port, inbox_port, front_port = reserve_ports()
    origin = f"http://127.0.0.1:{front_port}"
    inbox = f"http://127.0.0.1:{inbox_port}"
    admin_password = secrets.token_urlsafe(32)
    mailbox_key = secrets.token_urlsafe(32)
    env = dict(env, CS_BACKEND_URL=f"http://127.0.0.1:{backend_port}", CS_FRONTEND_ORIGIN=origin,
               CS_QA_ADMIN_PASSWORD=admin_password, CS_QA_MAILBOX_KEY=mailbox_key)
    backend_log, frontend_log = work / "backend.log", work / "frontend.log"
    with ExitStack() as services:
        backend = start(services, [str(java), "-cp", classpath,
                        "dev.codesomething.EmailBrowserFixture", str(work), str(backend_port), str(inbox_port)],
                        SYSTEM / "backend", env, backend_log)
        frontend = start(services, vite + ["preview", "--host", "127.0.0.1", "--strictPort",
                         "--port", str(front_port), "--outDir", str(site)], FRONTEND, env, frontend_log)
        try:
            wait_for_services(origin, inbox, (backend, frontend))
        except RuntimeError:
            for log in (backend_log, frontend_log):
                print("\n".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-20:]),
                      file=sys.stderr)
            raise
        print(f"Isolated {width}px services: frontend {front_port}, backend {backend_port}, mailbox {inbox_port}",
              flush=True)
        return run(origin, inbox, mailbox_key, admin_password, width, height)


def main():
    # Start with a clean application environment even when invoked from a deployment shell.
    env = {key: value for key, value in os.environ.items()
           if not key.upper().startswith(("CS_", "SPRING_", "VITE_", "SERVER_", "MANAGEMENT_"))
           and key.upper() not in {"JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS", "CLASSPATH"}}
    for key in ("CS_JAVA_HOME", "CS_MAVEN_HOME"):
        if key in os.environ:
            env[key] = os.environ[key]
    java_home = Path(env.get("CS_JAVA_HOME", "C:/Program Files (x86)/jdk/jdk21"))
    with tempfile.TemporaryDirectory(prefix="maqibu-browser-smoke-") as directory:
        work = Path(directory)
        build = work / "backend"
        site = work / "site"
        vite = ["node", "node_modules/vite/bin/vite.js"]
        print("Building isolated smoke frontend and backend", flush=True)
        subprocess.run(vite + ["build", "--outDir", str(site), "--logLevel", "error"],
                       cwd=FRONTEND, env=env, check=True)
        with (work / "build.log").open("wb") as output:
            built = subprocess.run(
                ["powershell.exe", "-NoProfile", "-File", str(SYSTEM / "tooling/backend.ps1"),
                 "-Action", "test", "-TestName", "PublicAccessTest#adminOverviewCountsTheBootstrapAdministratorSeparately",
                 "-BuildDirectory", str(build)],
                cwd=SYSTEM, env=env, stdout=output, stderr=subprocess.STDOUT,
            )
        if built.returncode:
            print((work / "build.log").read_text(errors="replace"), file=sys.stderr)
            built.check_returncode()
        report = build / "surefire-reports/TEST-dev.codesomething.PublicAccessTest.xml"
        classpath = ET.parse(report).find(".//property[@name='java.class.path']").get("value")
        passed, failed = 0, 0
        for width, height in ((1440, 900), (390, 844)):
            successes, failures = run_viewport(work / str(width), site, vite, java_home / "bin/java.exe",
                                               classpath, env, width, height)
            passed += successes
            failed += failures
        print(f"Browser smoke: {passed} passed, {failed} failed", flush=True)
    print(f"Stopped isolated services and removed {work}", flush=True)
    return int(failed > 0)


if __name__ == "__main__":
    sys.exit(main())
