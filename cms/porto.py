"""Admin for hub37t.dev: content.json -> index.html, plus a one-user editor behind a password."""
import argparse
import base64
import getpass
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import sys
import threading
import time
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
SITE = HERE.parent / "site"  # only used by --dev and `render`
URL = "https://hub37t.dev/"
MAX_UPLOAD = 2 * 1024 * 1024
MAX_JSON = 200 * 1024
HISTORY = 20
TRIES, BLOCK_SECONDS = 5, 15 * 60

# ---------------------------------------------------------------- validation

# "?" marks an optional field. A list means "any number of these".
SCHEMA = {
    "profile": {"photo": "image", "role": "line", "bio": "text"},
    "projects": [{"title": "line", "image": "image", "alt": "line?", "tags": ["tag"], "text": "text",
                  "stack": "line?", "walkthrough": "link?", "demo": "link?", "source": "link?"}],
    "work": [{"title": "line", "image": "image", "width": "size", "height": "size", "alt": "line?",
              "text": "text", "stack": "line?", "walkthrough": "link?", "link": "link?",
              "linkLabel": "line?"}],
    "experience": [{"when": "line", "title": "line", "org": "line?", "points": ["text"],
                    "photos": [{"image": "image", "width": "size", "height": "size", "alt": "line?"}]}],
    "certificates": [{"group": "line",
                      "items": [{"title": "line", "url": "link", "date": "line?", "badge": "image?"}]}],
    "research": {"question": "line", "topic": "text?"},
    "skills": [{"group": "line", "items": "text"}],
}
LENGTH = {"line": 300, "text": 2000, "link": 500, "image": 200, "tag": 40}
PATTERN = {
    "link": r"https://[^\s\"'<>\\]+|[a-z0-9-]+/",
    "image": r"(img|uploads)/[A-Za-z0-9_-][A-Za-z0-9._-]*(\?v=\d+)?",
}


class Invalid(ValueError):
    pass


class Conflict(Exception):
    pass


def validate(value, spec=SCHEMA, where="isi"):
    if isinstance(spec, dict):
        if not isinstance(value, dict) or set(value) - set(spec):
            raise Invalid(f"{where}: susunan data tidak dikenal")
        return {key: validate(value.get(key), sub, f"{where} > {key}") for key, sub in spec.items()}
    if isinstance(spec, list):
        if not isinstance(value, list) or len(value) > 40:
            raise Invalid(f"{where}: harus daftar, maksimal 40")
        return [validate(item, spec[0], f"{where} > {n}") for n, item in enumerate(value, 1)]
    if spec == "size":
        if type(value) is not int or not 0 < value <= 10000:
            raise Invalid(f"{where}: ukuran gambar tidak valid (unggah ulang gambarnya)")
        return value
    kind = spec.rstrip("?")
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise Invalid(f"{where}: harus teks")
    value = " ".join(value.split())
    try:
        value.encode()
    except UnicodeError:
        raise Invalid(f"{where}: ada karakter rusak")
    if not value:
        if spec.endswith("?"):
            return ""
        raise Invalid(f"{where}: wajib diisi")
    if len(value) > LENGTH[kind]:
        raise Invalid(f"{where}: terlalu panjang (maksimal {LENGTH[kind]} huruf)")
    if kind in PATTERN and not re.fullmatch(PATTERN[kind], value):
        hint = "harus diawali https://" if kind == "link" else "unggah gambarnya lewat tombol"
        raise Invalid(f"{where}: {hint}")
    if kind == "tag" and value not in TAGS:
        raise Invalid(f"{where}: label tidak dikenal")
    return value


# ---------------------------------------------------------------- rendering

TAGS = {
    "AI/ML": '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="flow" d="M13 11 23 16M13 23 23 18M13 25 23 30M13 37 23 32M29 18 37 23M29 30 37 25"/><circle cx="10" cy="10" r="3.5"/><circle cx="10" cy="24" r="3.5"/><circle cx="10" cy="38" r="3.5"/><circle cx="26" cy="17" r="3.5"/><circle cx="26" cy="31" r="3.5"/><circle cx="40" cy="24" r="3.5"/></svg>',
    "Computer Vision": '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 16V7h9M32 7h9v9M41 32v9h-9M16 41H7v-9"/><path class="flow" d="M10 24c4-7 9-10 14-10s10 3 14 10c-4 7-9 10-14 10s-10-3-14-10z"/><circle cx="24" cy="24" r="4.5"/></svg>',
    "5G": '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 42 24 19l8 23M19 34h10"/><circle cx="24" cy="15" r="3"/><path class="flow" d="M17 22a10 10 0 0 1 0-14M31 8a10 10 0 0 1 0 14M11 27a18 18 0 0 1 0-24M37 3a18 18 0 0 1 0 24"/></svg>',
    "Network Infrastructure": '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="flow" d="M24 17v8M10 33v-8h28v8M24 25v8"/><rect x="18" y="7" width="12" height="10" rx="2"/><rect x="5" y="33" width="10" height="9" rx="2"/><rect x="19" y="33" width="10" height="9" rx="2"/><rect x="33" y="33" width="10" height="9" rx="2"/></svg>',
}


def t(text):  # between tags
    return escape(text, quote=False)


def a(text):  # inside an attribute
    return escape(text, quote=True)


def button(href, label, primary=False):
    return f'<a class="btn{" primary" if primary else ""}" href="{a(href)}">{t(label)}</a>'


def project(p):
    walk = p["walkthrough"]
    title = f'<a href="{a(walk)}">{t(p["title"])}</a>' if walk else t(p["title"])
    out = ['  <article class="project">',
           f'    <a class="cover" href="{a(walk or p["image"])}"><img src="{a(p["image"])}" alt="{a(p["alt"] or p["title"])}"></a>',
           "    <div>",
           f"      <h3>{title}</h3>"]
    if p["tags"]:
        tags = "".join(f"<li>{TAGS[tag]}{t(tag)}</li>" for tag in p["tags"])
        out.append(f'      <ul class="tags">{tags}</ul>')
    out.append(f'      <p>{t(p["text"])}</p>')
    if p["stack"]:
        out.append(f'      <p class="stack">{t(p["stack"])}</p>')
    actions = ((walk and button(walk, "Read the walkthrough", True) or "")
               + (p["demo"] and button(p["demo"], "Try the live demo"))
               + (p["source"] and button(p["source"], "Source code")))
    if actions:
        out.append(f'      <div class="actions">{actions}</div>')
    return "\n".join(out + ["    </div>", "  </article>"])


def work(w):
    crop = " top-crop" if w["height"] > w["width"] else ""
    out = ["    <article>",
           f'      <a class="shot{crop}" href="{a(w["image"])}"><img src="{a(w["image"])}" width="{w["width"]}" height="{w["height"]}" alt="{a(w["alt"] or w["title"])}" loading="lazy"></a>',
           f'      <h3>{t(w["title"])}</h3>',
           f'      <p>{t(w["text"])}</p>']
    if w["stack"]:
        out.append(f'      <p class="stack">{t(w["stack"])}</p>')
    actions = ((w["walkthrough"] and button(w["walkthrough"], "Read the walkthrough", True) or "")
               + (w["link"] and button(w["link"], w["linkLabel"] or "Open")))
    if actions:
        out.append(f'      <div class="actions">{actions}</div>')
    return "\n".join(out + ["    </article>"])


def experience(e):
    out = ["    <li>", f'      <p class="when">{t(e["when"])}</p>', "      <div>", f'        <h3>{t(e["title"])}</h3>']
    if e["org"]:
        out.append(f'        <p class="org">{t(e["org"])}</p>')
    if e["points"]:
        out += ["        <ul>", *(f"          <li>{t(point)}</li>" for point in e["points"]), "        </ul>"]
    if e["photos"]:
        out.append('        <div class="photos">')
        out += [f'          <a href="{a(p["image"])}" style="--r:{p["width"] / p["height"]:.2f}"><img src="{a(p["image"])}" width="{p["width"]}" height="{p["height"]}" alt="{a(p["alt"] or e["title"])}" loading="lazy"></a>'
                for p in e["photos"]]
        out.append("        </div>")
    return "\n".join(out + ["      </div>", "    </li>"])


def certificate_group(g):
    out = ["    <div>", f'      <h3>{t(g["group"])}</h3>', "      <ul>"]
    for c in g["items"]:
        badge = f'<img src="{a(c["badge"])}" width="240" height="240" alt="" loading="lazy">' if c["badge"] else ""
        date = f'<span>{t(c["date"])}</span>' if c["date"] else ""
        out.append(f'        <li><a href="{a(c["url"])}">{badge}{t(c["title"])}</a>{date}</li>')
    return "\n".join(out + ["      </ul>", "    </div>"])


def person(profile):
    data = {
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        "mainEntity": {
            "@type": "Person",
            "name": "Hubert Cendana",
            "alternateName": "HUB37T",
            "url": URL,
            "image": URL + profile["photo"],
            "affiliation": {"@type": "CollegeOrUniversity", "name": "Universitas Brawijaya"},
            "knowsAbout": [part.strip() for part in profile["role"].split(",") if part.strip()],
            "sameAs": ["https://github.com/HUB37T", "https://www.linkedin.com/in/hubert-cendana",
                       "https://public.tableau.com/app/profile/hubert.cendana"],
        },
    }
    # "<" escaped so a value can never close the surrounding <script>
    return json.dumps(data, indent=2, ensure_ascii=False).replace("<", "\\u003c")


COUNT = {3: "three", 4: "four"}


def render(content):
    c = validate(content)
    walkthroughs = sum(bool(p["walkthrough"]) for p in c["projects"])
    summary = f"Portfolio with a walkthrough of {COUNT[walkthroughs]} projects." if walkthroughs in COUNT else "Portfolio and projects."
    values = {
        "description": a(f'Hubert Cendana: {c["profile"]["role"]}. {summary}'),
        "person": person(c["profile"]),
        "photo": a(c["profile"]["photo"]),
        "role": t(c["profile"]["role"]),
        "bio": t(c["profile"]["bio"]),
        "projects": "\n".join(map(project, c["projects"])),
        "work": "\n".join(map(work, c["work"])),
        "experience": "\n".join(map(experience, c["experience"])),
        "certificates": "\n".join(map(certificate_group, c["certificates"])),
        "question": t(c["research"]["question"]),
        "topic": t(c["research"]["topic"]),
        "skills": "\n".join(f'    <div><dt>{t(s["group"])}</dt><dd>{t(s["items"])}</dd></div>' for s in c["skills"]),
    }
    template = (HERE / "template.html").read_text(encoding="utf-8")
    # one pass, so "{{...}}" typed into a field stays as text
    return re.sub(r"\{\{(\w+)\}\}", lambda m: values[m[1]], template)


# ---------------------------------------------------------------- storage

def write(path, data, mode=0o644):
    temp = path.with_name(path.name + ".tmp")
    temp.write_bytes(data)
    temp.chmod(mode)
    os.replace(temp, path)


def dump(content):
    return (json.dumps(content, indent=2, ensure_ascii=False) + "\n").encode()


class Store:
    def __init__(self, data):
        self.data = Path(data)
        self.content = self.data / "content.json"
        self.public = self.data / "public"
        self.uploads = self.data / "uploads"
        self.history = self.data / "history"
        self.lock = threading.Lock()

    def publish(self):
        """Create what is missing (first run: seed content), then rebuild the page."""
        for folder in (self.data, self.public, self.uploads, self.history):
            folder.mkdir(parents=True, exist_ok=True)
        if not self.content.exists():
            write(self.content, (HERE / "content.json").read_bytes())
        self._page(self.load()[0])

    def _page(self, content):
        write(self.public / "index.html", render(content).encode())

    def load(self):
        raw = self.content.read_bytes()
        return json.loads(raw), hashlib.sha256(raw).hexdigest()[:16]

    def versions(self):
        return sorted(self.history.glob("*.json"))

    def save(self, content, rev):
        content = validate(content)
        with self.lock:
            if rev != self.load()[1]:
                raise Conflict
            write(self.history / f"{time.time_ns():020d}.json", self.content.read_bytes())
            for old in self.versions()[:-HISTORY]:
                old.unlink()
            write(self.content, dump(content))
            self._page(content)

    def undo(self):
        with self.lock:
            versions = self.versions()
            if not versions:
                return False
            raw = versions[-1].read_bytes()
            self._page(json.loads(raw))
            write(self.content, raw)
            versions[-1].unlink()
            return True

    def upload(self, data):
        if data[:3] == b"\xff\xd8\xff":
            ext = "jpg"
        elif data[:8] == b"\x89PNG\r\n\x1a\n":
            ext = "png"
        elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            ext = "webp"
        else:
            raise Invalid("File itu bukan gambar WebP, JPEG, atau PNG")
        # shortcut: unused uploads are kept (undo may need them), clean up if the disk ever matters
        name = f"{hashlib.sha256(data).hexdigest()[:20]}.{ext}"
        with self.lock:
            write(self.uploads / name, data)
        return f"uploads/{name}"


# ---------------------------------------------------------------- login

def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


class Login:
    def __init__(self, path):
        self.path = path
        self.failed = {}  # address -> (count, time of last failure)
        self.lock = threading.Lock()  # also keeps scrypt to one at a time

    def check(self, address, header):
        try:
            ip = ipaddress.ip_address(address)
            if ip.version == 6:  # one visitor usually owns a whole /64
                address = str(ipaddress.ip_network(f"{address}/64", strict=False))
        except ValueError:
            pass
        with self.lock:
            now = time.monotonic()
            count, last = self.failed.get(address, (0, now))
            if now - last > BLOCK_SECONDS:
                count = 0
            if count >= TRIES:
                return 429
            if not header:
                return 401  # the browser's first visit, not a guess
            if not self.path.exists():
                return 503
            if self._right(header):
                self.failed.pop(address, None)
                return 200
            if len(self.failed) > 5000:
                self.failed = {k: v for k, v in self.failed.items() if now - v[1] <= BLOCK_SECONDS}
            self.failed[address] = (count + 1, now)
            return 401

    def _right(self, header):
        try:
            scheme, value = header.split(" ", 1)
            user, password = base64.b64decode(value, validate=True).decode().split(":", 1)
            salt, wanted = (bytes.fromhex(part) for part in self.path.read_text().strip().split(":"))
        except (ValueError, UnicodeError):
            return False
        return (scheme.lower() == "basic" and user == "admin"
                and hmac.compare_digest(password_hash(password, salt), wanted))


def set_password(data, password):
    salt = secrets.token_bytes(16)
    Path(data).mkdir(parents=True, exist_ok=True)
    write(Path(data) / "password", f"{salt.hex()}:{password_hash(password, salt).hex()}\n".encode(), 0o600)


# ---------------------------------------------------------------- server

class Handler(SimpleHTTPRequestHandler):
    timeout = 30

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def end_headers(self):
        if self.path.startswith("/admin"):
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Robots-Tag", "noindex, nofollow")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy",
                             "default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; "
                             "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        super().end_headers()

    def reply(self, status, body=b"", kind="text/plain; charset=utf-8", headers=()):
        if isinstance(body, (dict, list)):
            body, kind = json.dumps(body).encode(), "application/json"
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def logged_in(self):
        address = self.headers.get("CF-Connecting-IP") or self.client_address[0]
        status = self.server.login.check(address, self.headers.get("Authorization"))
        if status == 200:
            return True
        self.drain()
        messages = {401: "Perlu login.", 429: "Terlalu banyak salah password. Coba lagi 15 menit lagi.",
                    503: "Password admin belum dibuat di server."}
        extra = [("WWW-Authenticate", 'Basic realm="Admin hub37t.dev", charset="UTF-8"')] if status == 401 else []
        self.reply(status, messages[status], headers=extra)
        return False

    def length(self):
        value = self.headers.get("Content-Length", "")
        return int(value) if value.isdigit() else 0

    def drain(self):
        left = min(self.length(), 4 * MAX_UPLOAD) if self.command in ("PUT", "POST") else 0
        while left > 0:
            chunk = self.rfile.read(min(left, 65536))
            if not chunk:
                break
            left -= len(chunk)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/admin":
            return self.reply(308, headers=[("Location", "/admin/")])
        if not path.startswith("/admin/"):
            return super().do_GET() if self.server.dev else self.reply(404, "Not found")
        if not self.logged_in():
            return
        files = {"/admin/": ("admin.html", "text/html; charset=utf-8"),
                 "/admin/admin.js": ("admin.js", "text/javascript; charset=utf-8")}
        if path in files:
            name, kind = files[path]
            return self.reply(200, (HERE / name).read_bytes(), kind)
        if path == "/admin/api/content":
            store = self.server.store
            content, rev = store.load()
            return self.reply(200, {"content": content, "rev": rev, "canUndo": bool(store.versions())})
        self.reply(404, "Not found")

    def do_HEAD(self):
        if self.server.dev and not self.path.startswith("/admin"):
            return super().do_HEAD()
        self.reply(404)

    def do_PUT(self):
        self.change({"/admin/api/content": (MAX_JSON, self.save)})

    def do_POST(self):
        self.change({"/admin/api/undo": (MAX_JSON, self.undo), "/admin/api/upload": (MAX_UPLOAD, self.upload)})

    def change(self, routes):
        route = routes.get(urlsplit(self.path).path)
        if not route:
            self.drain()
            return self.reply(404, "Not found")
        if not self.logged_in():
            return
        # the browser sends the password by itself, so only our own page may change things
        if self.headers.get("Origin") != self.server.origin:
            self.drain()
            return self.reply(403, "Permintaan dari halaman lain ditolak.")
        limit, action = route
        if self.length() > limit:
            self.drain()
            return self.reply(413, {"error": "Terlalu besar (gambar maksimal 2 MB)."})
        try:
            action(self.rfile.read(self.length()))
        except Conflict:
            self.reply(409, {"error": "Isi sudah diubah dari tempat lain. Muat ulang halaman dulu."})
        except Invalid as error:
            self.reply(400, {"error": str(error)})
        except (ValueError, RecursionError):
            self.reply(400, {"error": "Data tidak terbaca."})

    def save(self, body):
        data = json.loads(body)
        if not isinstance(data, dict):
            raise Invalid("Data tidak terbaca.")
        self.server.store.save(data.get("content"), data.get("rev"))
        self.reply(200, {"ok": True})

    def undo(self, _body):
        if not self.server.store.undo():
            raise Invalid("Belum ada simpanan yang bisa dibatalkan.")
        self.reply(200, {"ok": True})

    def upload(self, body):
        self.reply(200, {"image": self.server.store.upload(body)})

    def translate_path(self, path):  # --dev only; on the VM Caddy serves these
        clean = urlsplit(path).path
        if clean in ("/", "/index.html"):
            return str(self.server.store.public / "index.html")
        match = re.fullmatch(r"/uploads/([A-Za-z0-9]+\.(jpg|png|webp))", clean)
        if match:
            return str(self.server.store.uploads / match[1])
        return super().translate_path(path)


def make_server(data, port, origin=None, dev=False):
    store = Store(data)
    store.publish()
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.store, server.dev = store, dev
    server.login = Login(store.data / "password")
    server.origin = origin or f"http://localhost:{server.server_port}"
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["serve", "publish", "render", "set-password"])
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--dev", action="store_true", help="also serve the site, for trying it on a laptop")
    parser.add_argument("--data", default=os.environ.get("PORTO_DATA", "/var/lib/porto"), help="where content lives")
    args = parser.parse_args()
    data = args.data
    if args.command == "render":
        seed = json.loads((HERE / "content.json").read_text(encoding="utf-8"))
        (SITE / "index.html").write_text(render(seed), encoding="utf-8", newline="\n")
    elif args.command == "publish":
        Store(data).publish()
    elif args.command == "set-password":
        first = getpass.getpass("Password baru (minimal 10 karakter): ")
        if len(first) < 10:
            sys.exit("Terlalu pendek, tidak disimpan.")
        if getpass.getpass("Ketik sekali lagi: ") != first:
            sys.exit("Tidak sama, tidak disimpan.")
        set_password(data, first)
        print("Tersimpan. Nama pengguna: admin")
    else:
        origin = None if args.dev else os.environ.get("PORTO_ORIGIN", "https://hub37t.dev")
        make_server(data, args.port, origin, args.dev).serve_forever()


if __name__ == "__main__":
    main()
