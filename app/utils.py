import os
import socket
import sys
import time
import urllib.error
import urllib.request


def get_application_path() -> str:
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


APPLICATION_PATH = get_application_path()


def resource_path(relative_path: str) -> str:
    base_path = getattr(sys, "_MEIPASS", APPLICATION_PATH)
    return os.path.join(base_path, relative_path)


def is_port_available(port: int) -> bool:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind(("127.0.0.1", port))
        sock.close()
        return True
    except OSError:
        return False


def is_server_ready(url: str, max_attempts: int = 30, delay_s: float = 0.1) -> bool:
    for _ in range(max_attempts):
        try:
            urllib.request.urlopen(url, timeout=1)
            return True
        except (urllib.error.URLError, ConnectionRefusedError, OSError):
            time.sleep(delay_s)
    return False
