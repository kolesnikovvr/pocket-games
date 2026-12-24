"""Copy finished projects from ../games and rebuild the front page.
Usage: python publish.py fireworks midnight ...   (names from THINGS below)"""
import html, json, pathlib, re, shutil, sys

HERE = pathlib.Path(__file__).resolve().parent
SOURCE = HERE.parent / "games"
SITE = "https://kolesnikovvr.github.io/pocket-games/"
THINGS = json.loads((HERE / "things.json").read_text(encoding="utf-8"))
SKIP = shutil.ignore_patterns("target", "node_modules", "docs", "__pycache__", ".git")
PATHS = re.compile(rb"[A-Za-z]:[\\/]+Users[\\/]|/c/Users/|scratch-workspaces|kolesnikov[a-z]*@", re.I)
PRIVATE = re.compile(rb"[A-Za-z]:[\\/]+Users[\\/]|/c/Users/|@gmail|scratch-workspaces", re.I)

for name in sys.argv[1:]:
    assert name in THINGS, name
    for target, origin, skip in ((HERE / name, SOURCE / name, SKIP), (HERE / "docs" / name, SOURCE / name / "docs", None)):
        shutil.rmtree(target, ignore_errors=True)
        shutil.copytree(origin, target, ignore=skip)
        for f in target.rglob("*"):
            # Licence texts must keep the addresses of third-party authors, so only paths count there.
            check = PATHS if f.name in ("LICENSES.txt", "THIRD-PARTY.txt", "OFL.txt") else PRIVATE
            if f.is_file() and check.search(f.read_bytes()):
                sys.exit(f"private path or address in {f}")

live = [n for n in THINGS if (HERE / "docs" / n / "index.html").exists()]
cards = "\n".join(
    f'<li><a href="{n}/"><img src="{n}/preview.png" width="1200" height="630" alt="" loading="lazy">'
    f"<h2>{html.escape(THINGS[n][0])}</h2></a><p>{html.escape(THINGS[n][1])}</p></li>" for n in live)
page = (HERE / "front.html").read_text(encoding="utf-8").replace("<!--CARDS-->", cards)
(HERE / "docs").mkdir(exist_ok=True)
(HERE / "docs" / "index.html").write_text(page, encoding="utf-8", newline="\n")
(HERE / "docs" / ".nojekyll").touch()

rows = "\n".join(f"| [{THINGS[n][0]}]({SITE}{n}/) | {THINGS[n][1]} | [`{n}/`]({n}/) |" for n in live)
readme = (HERE / "README.md").read_text(encoding="utf-8")
readme = re.sub(r"(?s)(<!--LIST-->).*(<!--/LIST-->)", lambda m: f"{m[1]}\n| Open | What it is | Source |\n|---|---|---|\n{rows}\n{m[2]}", readme)
(HERE / "README.md").write_text(readme, encoding="utf-8", newline="\n")
print("live:", ", ".join(live))
