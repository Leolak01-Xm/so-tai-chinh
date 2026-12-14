import http.server
import socket
import socketserver
import sys
import threading
import webbrowser
import os

PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8080
OPEN_BROWSER = "--no-browser" not in sys.argv


class PWARequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'application/javascript; charset=utf-8',
        '.mjs': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.webmanifest': 'application/manifest+json; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.ico': 'image/x-icon',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, format, *args):
        # Keep console output clean
        pass


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    lan_ip = get_lan_ip()
    local_url = f"http://localhost:{PORT}"
    lan_url = f"http://{lan_ip}:{PORT}"

    print("=" * 62)
    print("  SO TAI CHINH - UNG DUNG QUAN LY TAI CHINH CA NHAN (PWA)")
    print("=" * 62)
    print(f"  May tinh (Windows) : {local_url}")
    if lan_ip != "127.0.0.1":
        print(f"  Dien thoai (Wi-Fi) : {lan_url}")
    print("-" * 62)
    print("  Du lieu duoc luu cuc bo an toan trong trinh duyet (IndexedDB).")
    print("  Nhan Ctrl + C de dung may chu.")
    print("=" * 62)

    if OPEN_BROWSER:
        threading.Timer(0.8, lambda: webbrowser.open(local_url)).start()

    with ReusableTCPServer(("0.0.0.0", PORT), PWARequestHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nDa dung may chu.")


if __name__ == "__main__":
    main()
