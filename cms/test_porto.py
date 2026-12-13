"""python cms/test_porto.py"""
import base64
import copy
import json
import re
import sys
import tempfile
import threading
from http.client import HTTPConnection
from pathlib import Path

sys.dont_write_bytecode = True
import porto

seed = json.loads((porto.HERE / "content.json").read_text(encoding="utf-8"))

# the committed page is exactly what the seed content renders to (run `python cms/porto.py render`)
assert porto.render(seed) == (porto.SITE / "index.html").read_text(encoding="utf-8")


def changed(edit):
    content = copy.deepcopy(seed)
    edit(content)
    return content


# typed text stays text, also inside the JSON-LD script and when it looks like a placeholder
evil = '</script><script>alert(1)</script> "x" {{projects}}'
page = porto.render(changed(lambda c: (c["profile"].update(bio=evil, role=evil), c["projects"][0].update(alt=evil))))
assert "<script>alert" not in page and "&lt;script&gt;" in page and "{{projects}}" in page
assert page.count("</script>") == porto.render(seed).count("</script>")
assert 'alt="&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt; &quot;x&quot;' in page

for bad in [
    lambda c: c["projects"][0].update(source="javascript:alert(1)"),
    lambda c: c["projects"][0].update(source="http://example.com"),
    lambda c: c["projects"][0].update(walkthrough="//evil.example/"),
    lambda c: c["profile"].update(photo="img/../../etc/passwd"),
    lambda c: c["profile"].update(photo="https://example.com/a.png"),
    lambda c: c["profile"].update(bio=""),
    lambda c: c["profile"].update(bio="x" * 2001),
    lambda c: c["profile"].update(bio="\ud800"),
    lambda c: c["projects"][0].update(tags=["Blockchain"]),
    lambda c: c["work"][0].update(width="1600"),
    lambda c: c["work"][0].update(height=0),
    lambda c: c.update(extra=1),
    lambda c: c.pop("skills"),
]:
    try:
        porto.validate(changed(bad))
    except porto.Invalid:
        continue
    raise AssertionError("accepted bad content")

# a new project with only the required fields still renders
bare = {"title": "New", "image": "uploads/abc.jpg", "text": "Words", "tags": []}
page = porto.render(changed(lambda c: c["projects"].append(bare)))
assert '<a class="cover" href="uploads/abc.jpg">' in page and "<h3>New</h3>" in page
assert "Portfolio with a walkthrough of three projects." in page

# other work can have a walkthrough page next to its own link
page = porto.render(changed(lambda c: c["work"][0].update(walkthrough="network/", link="https://example.com/r.pdf")))
assert '<a class="btn primary" href="network/">Read the walkthrough</a><a class="btn" href="https://example.com/r.pdf">' in page

# every label the editor offers is one the server accepts and draws
choices = json.loads(re.search(r'"tags", \{ choices: (\[[^\]]*\])', (porto.HERE / "admin.js").read_text(encoding="utf-8")).group(1))
assert choices == list(porto.TAGS) == ["AI/ML", "Computer Vision", "5G", "Network Infrastructure"]
page = porto.render(changed(lambda c: c["projects"][0].update(tags=choices)))
assert all(f"</svg>{tag}</li>" in page for tag in choices)

# ---------------------------------------------------------------- over HTTP

temp = tempfile.TemporaryDirectory()
data = Path(temp.name)
porto.Handler.log_message = lambda *args: None
server = porto.make_server(data, 0, origin="https://hub37t.dev")
threading.Thread(target=server.serve_forever, daemon=True).start()

PASSWORD = "correct horse battery"


def call(method, path, body=None, password=PASSWORD, origin="https://hub37t.dev", ip="203.0.113.1"):
    headers = {"CF-Connecting-IP": ip}
    if password is not None:
        headers["Authorization"] = "Basic " + base64.b64encode(f"admin:{password}".encode()).decode()
    if origin:
        headers["Origin"] = origin
    connection = HTTPConnection("127.0.0.1", server.server_port, timeout=10)
    connection.request(method, path, body, headers)
    response = connection.getresponse()
    result = response.status, response.read(), response.headers
    connection.close()
    return result


def current():
    return json.loads(call("GET", "/admin/api/content")[1])


def home():
    return (data / "public" / "index.html").read_text(encoding="utf-8")


assert call("GET", "/admin/")[0] == 503  # no password set yet: nobody gets in
porto.set_password(data, PASSWORD)
assert PASSWORD not in (data / "password").read_text()

status, _, headers = call("GET", "/admin/", password=None)
assert status == 401 and headers["WWW-Authenticate"].startswith("Basic")
status, body, headers = call("GET", "/admin/")
assert status == 200 and headers["X-Robots-Tag"] and headers["X-Frame-Options"] == "DENY"
assert call("GET", "/admin/admin.js", password=None)[0] == 401
assert call("GET", "/admin/api/content", password=None)[0] == 401

# without --dev nothing but /admin exists, so the data folder and code cannot be fetched
for path in ("/", "/style.css", "/uploads/x.jpg", "/content.json", "/admin/porto.py", "/admin/../porto.py"):
    assert call("GET", path)[0] == 404, path
    assert call("HEAD", path)[0] == 404, path

# save, stale save, undo
state = current()
assert state["canUndo"] is False
new = changed(lambda c: c["profile"].update(bio="Edited bio"))
payload = json.dumps({"content": new, "rev": state["rev"]})
assert call("PUT", "/admin/api/content", payload, origin=None)[0] == 403
assert call("PUT", "/admin/api/content", payload, origin="https://evil.example")[0] == 403
assert call("PUT", "/admin/api/content", payload, password=None)[0] == 401
assert "Edited bio" not in home()
assert call("PUT", "/admin/api/content", payload)[0] == 200
assert "Edited bio" in home() and current()["canUndo"]
assert call("PUT", "/admin/api/content", payload)[0] == 409  # second tab with the old rev
for junk in (b"not json", b"[]", b'{"content": null}', b"[" * 100000):
    assert call("PUT", "/admin/api/content", junk)[0] == 400, junk[:10]
assert call("PUT", "/admin/api/content", b"x" * (porto.MAX_JSON + 1))[0] == 413
assert "Edited bio" in home()
assert call("POST", "/admin/api/undo", b"")[0] == 200
assert "Edited bio" not in home() and current()["content"] == seed
assert call("POST", "/admin/api/undo", b"")[0] == 400

# history is capped
for n in range(porto.HISTORY + 3):
    server.store.save(changed(lambda c: c["profile"].update(bio=f"v{n}")), server.store.load()[1])
assert len(server.store.versions()) == porto.HISTORY

# a restart keeps the edited content
porto.Store(data).publish()
assert f"v{porto.HISTORY + 2}" in home()

# uploads
webp = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"0" * 50
status, body, _ = call("POST", "/admin/api/upload", webp)
name = json.loads(body)["image"]
assert status == 200 and name.endswith(".webp") and (data / name).read_bytes() == webp
porto.validate(changed(lambda c: c["profile"].update(photo=name)))
assert call("POST", "/admin/api/upload", b"<svg onload=alert(1)>")[0] == 400
assert call("POST", "/admin/api/upload", b"\xff\xd8\xff" + b"0" * porto.MAX_UPLOAD)[0] == 413
assert len(list((data / "uploads").iterdir())) == 1

# five wrong passwords block that visitor only, even with the right one afterwards
for _ in range(porto.TRIES):
    assert call("GET", "/admin/", password="wrong")[0] == 401
assert call("GET", "/admin/")[0] == 429
assert call("GET", "/admin/", ip="198.51.100.7")[0] == 200
for n in range(porto.TRIES):  # same IPv6 /64 counts as one visitor
    call("GET", "/admin/", password="wrong", ip=f"2001:db8::{n}")
assert call("GET", "/admin/", ip="2001:db8::ffff")[0] == 429

server.shutdown()
server.server_close()
temp.cleanup()
print("admin ok")
