"""Verify delivery by the packaged backend against authenticated loopback TLS receivers."""
import argparse
import base64
import contextlib
import email
import email.policy
import http.server
import json
import os
import re
import secrets
import socket
import socketserver
import ssl
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from queue import Queue

SYSTEM = Path(__file__).resolve().parents[2]
SENDER = "no-reply@example.test"
RECIPIENT = "student+transport@example.test"
ADMIN_PASSWORD = "Transport-Preview-Admin-92"
SMTP_USER = "fixture-smtp-account"
SMTP_PASSWORD = "fixture-smtp-password"
TOKEN = "fixture-api-token-unsafe-to-echo"


class SmtpReceiver(socketserver.BaseRequestHandler):
    def handle(self):
        connection = self.request
        secured = self.server.server_address[1] == 465
        if secured:
            connection = self.server.tls.wrap_socket(connection, server_side=True)
        reader = connection.makefile("rb")
        try:
            connection.sendall(b"220 localhost ESMTP\r\n")
            authenticated = False
            while line := reader.readline():
                command = line.decode("ascii").strip()
                if command.startswith("EHLO"):
                    extension = b"AUTH PLAIN" if secured else b"STARTTLS"
                    connection.sendall(b"250-localhost\r\n250 " + extension + b"\r\n")
                elif command == "STARTTLS":
                    assert not secured
                    connection.sendall(b"220 Start TLS\r\n")
                    reader.close()
                    connection = self.server.tls.wrap_socket(connection, server_side=True)
                    reader = connection.makefile("rb")
                    secured = True
                elif command.startswith("AUTH PLAIN"):
                    assert secured, "Authentication must occur over TLS"
                    encoded = command.removeprefix("AUTH PLAIN").strip()
                    if not encoded:
                        connection.sendall(b"334 \r\n")
                        encoded = reader.readline().strip()
                    credentials = base64.b64decode(encoded).split(b"\0")
                    assert credentials[-2:] == [SMTP_USER.encode(), SMTP_PASSWORD.encode()]
                    authenticated = True
                    connection.sendall(b"235 Authenticated\r\n")
                elif command.startswith(("MAIL FROM:", "RCPT TO:")):
                    assert authenticated, "Client must authenticate before submitting a letter"
                    expected = SENDER if command.startswith("MAIL FROM:") else RECIPIENT
                    assert "<" + expected + ">" in command
                    connection.sendall(b"250 OK\r\n")
                elif command == "DATA":
                    assert authenticated
                    connection.sendall(b"354 Send message\r\n")
                    lines = []
                    while content := reader.readline():
                        if content == b".\r\n":
                            break
                        lines.append(content[1:] if content.startswith(b"..") else content)
                    self.server.received.put(email.message_from_bytes(b"".join(lines), policy=email.policy.default))
                    connection.sendall(b"250 Accepted\r\n")
                elif command == "QUIT":
                    connection.sendall(b"221 Bye\r\n")
                    return
                else:
                    connection.sendall(b"500 Unexpected command\r\n")
        finally:
            reader.close()
            connection.close()


class HttpsReceiver(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        assert self.headers["Authorization"] == "Bearer " + TOKEN
        letter = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.received.put(letter)
        rejected = self.path.startswith("/reject")
        response = (
            ("domain not verified " + TOKEN + " " + RECIPIENT + " 123456 " + "echo " * 300).encode()
            if rejected else b'{"id":"fixture-message"}'
        )
        self.send_response(403 if rejected else 200)
        self.send_header("Content-Length", str(len(response)))
        self.end_headers()
        self.wfile.write(response)

    def log_message(self, *_):
        pass


@contextlib.contextmanager
def receiver(server, tls):
    with server:
        server.received = Queue()
        if isinstance(server, http.server.ThreadingHTTPServer):
            server.socket = tls.wrap_socket(server.socket, server_side=True)
        else:
            server.tls = tls
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


@contextlib.contextmanager
def backend(java, jar, root, trust, settings):
    root.mkdir()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    env = {name: value for name, value in os.environ.items() if not name.startswith(("CS_", "SPRING_", "SERVER_"))}
    env.update(settings, CS_PUBLIC="true", CS_RUNNER_MODE="docker_only", CS_RUNNER_ENABLED="false",
               CS_MAIL_CHECK_DOMAIN="false",
               CS_DATA_DIRECTORY=str(root / "db"), CS_FRONTEND_ORIGIN=origin, CS_BACKEND_PORT=str(port),
               CS_JWT_SECRET=base64.b64encode(secrets.token_bytes(32)).decode(), CS_INITIAL_ADMIN_PASSWORD=ADMIN_PASSWORD)

    def request(path, body=None, token=None):
        headers = {"Origin": origin}
        if body is not None:
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = "Bearer " + token
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(origin + "/api/v1/" + path, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as error:
            return error.code, json.load(error)

    log = root / "backend.log"
    with log.open("wb") as handle:
        process = subprocess.Popen(
            [str(java), f"-Djavax.net.ssl.trustStore={trust}", "-Djavax.net.ssl.trustStorePassword=fixture-trust",
             "-jar", str(jar), "--server.address=127.0.0.1"],
            cwd=SYSTEM, env=env, stdout=handle, stderr=subprocess.STDOUT,
        )
        try:
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError(log.read_text("utf-8", errors="replace"))
                try:
                    if request("auth/config")[0] == 200:
                        break
                except OSError:
                    time.sleep(.25)
            else:
                raise RuntimeError("Backend did not start")
            yield request, log
        finally:
            process.terminate()
            process.wait(timeout=15)


def test_message(text):
    assert re.search(r"验证码： [0-9]{6}\b", text)
    for fragment in ("码起步", "注册学习账号", "10 分钟", "如非本人操作请忽略"):
        assert fragment in text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--java", type=Path, required=True, help="JDK 21 java executable")
    parser.add_argument("--jar", type=Path, required=True)
    parser.add_argument("--openssl", default="openssl")
    args = parser.parse_args()
    args.java = args.java.resolve(strict=True)
    args.jar = args.jar.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="maqibu-mail-transport-") as directory:
        root = Path(directory)
        cert, key, trust = (root / name for name in ("certificate.pem", "key.pem", "trust.p12"))
        subprocess.run([args.openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost",
                        "-keyout", str(key), "-out", str(cert)], check=True, capture_output=True)
        keytool = args.java.with_name("keytool" + args.java.suffix)
        subprocess.run([str(keytool), "-importcert", "-noprompt", "-alias", "localhost", "-file", str(cert),
                        "-keystore", str(trust), "-storepass", "fixture-trust"], check=True, capture_output=True)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert, key)

        for port in (465, 587):
            server = socketserver.ThreadingTCPServer(("127.0.0.1", port), SmtpReceiver)
            settings = dict(CS_MAIL_MODE="smtp", CS_MAIL_HOST="localhost", CS_MAIL_PORT=str(port),
                            CS_MAIL_FROM=SENDER, CS_MAIL_USERNAME=SMTP_USER, CS_MAIL_PASSWORD=SMTP_PASSWORD)
            with receiver(server, tls), backend(args.java, args.jar, root / str(port), trust, settings) as (request, _):
                status, result = request("auth/register/code", {"email": RECIPIENT})
                assert status == 200, result
                letter = server.received.get(timeout=2)
                assert letter["From"].addresses[0].display_name == "码起步", letter["From"]
                assert letter["From"].addresses[0].addr_spec == SENDER
                assert letter["Date"].datetime.tzinfo is not None
                assert letter["Message-ID"]
                assert letter.get_content_type() == "text/plain"
                test_message(letter.get_content())
                token = request("auth/login", {"username": "admin", "password": ADMIN_PASSWORD})[1]["token"]
                health = request("admin/system/health", token=token)[1]["mail"]
                assert health == {"mode": "smtp", "configured": True, "from": SENDER,
                                  "target": f"localhost:{port}", "recentFailures24h": 0}
            print(f"SMTP {port}: TLS, AUTH, From, Date and plain text passed")

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), HttpsReceiver)
        with receiver(server, tls):
            url = f"https://localhost:{server.server_port}"
            for path in ("send", "reject"):
                settings = dict(CS_MAIL_MODE="https", CS_MAIL_FROM=SENDER, CS_MAIL_API_TOKEN=TOKEN,
                                CS_MAIL_API_URL=url + f"/{path}?fixture=private-url-fragment")
                with backend(args.java, args.jar, root / path, trust, settings) as (request, log):
                    token = request("auth/login", {"username": "admin", "password": ADMIN_PASSWORD})[1]["token"]
                    if path == "send":
                        assert request("auth/register/code", {"email": RECIPIENT})[0] == 200
                        letter = server.received.get(timeout=2)
                        assert letter["from"] == f"码起步 <{SENDER}>", letter["from"]
                        assert letter["to"] == [RECIPIENT]
                        test_message(letter["text"])
                        assert request("admin/system/mail-test", {"email": RECIPIENT}, token) == (200, {"status": "sent"})
                        assert server.received.get(timeout=2)["subject"] == "码起步邮件配置测试"
                    else:
                        status, result = request("admin/system/mail-test", {"email": RECIPIENT}, token)
                        assert status == 503 and result["code"] == "MAIL_UNAVAILABLE", result
                        assert "HTTP 403" in result["message"] and "尚未验证" in result["message"], result
                        for secret in (TOKEN, RECIPIENT, "123456", "private-url-fragment"):
                            assert secret not in json.dumps(result) and secret not in log.read_text("utf-8")
                        assert request("admin/audit?action=mail_test_sent", token=token)[1]["total"] == 0
                    health = request("admin/system/health", token=token)[1]["mail"]
                    assert health == {"mode": "https", "configured": True, "from": SENDER,
                                      "target": "localhost", "recentFailures24h": int(path == "reject")}
                print(f"HTTPS {path}: Bearer, JSON, sender address and safe health/diagnostics passed")


if __name__ == "__main__":
    main()
