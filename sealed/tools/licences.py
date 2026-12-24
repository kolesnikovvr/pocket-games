"""Writes docs/THIRD-PARTY.txt: every package that goes into docs/letter.wasm, with its licence texts. Run from the project folder."""
import glob, json, os, re, subprocess
T = "wasm32-unknown-unknown"
tree = subprocess.run(["cargo", "tree", "--locked", "--target", T, "-e", "normal", "--prefix", "none", "-f", "{p}"], capture_output=True, text=True, check=True).stdout
used = {tuple(l.split()[:2]) for l in tree.splitlines() if l.strip()}
meta = json.loads(subprocess.run(["cargo", "metadata", "--locked", "--format-version", "1", "--filter-platform", T], capture_output=True, encoding="utf8", check=True).stdout)
packs = sorted((p for p in meta["packages"] if (p["name"], "v" + p["version"]) in used and p["source"]), key=lambda p: (p["name"], p["version"]))
out = ["Do not open till 2028 is licensed under AGPL-3.0-only. It contains the work of others:", "",
       "Fonts Oranienbaum and Marck Script: SIL Open Font License 1.1, see fonts/LICENSES.txt", "",
       "Rust packages compiled into letter.wasm or used to build it:", ""]
texts = {}
for p in packs:
    out.append(f"  {p['name']} {p['version']}: {p['license']}  {p['repository'] or ''}".rstrip())
    found = False
    for f in sorted(glob.glob(os.path.join(glob.escape(os.path.dirname(p["manifest_path"])), "*"))):
        if re.match(r"(LICEN[CS]E|COPYING|COPYRIGHT|NOTICE)", os.path.basename(f), re.I) and os.path.isfile(f):
            t = open(f, encoding="utf8", errors="replace").read().replace("\r", "").strip()
            texts.setdefault(" ".join(t.split()), [t, []])[1].append(p["name"]); found = True
    if not found:
        out.append("      (the package carries no licence file; its authors: " + (", ".join(re.sub(r"\s*<.*?>", "", a) for a in p["authors"]) or "see the repository") + ")")
for t, names in texts.values():
    out += ["", "-" * 100, "For: " + ", ".join(dict.fromkeys(names)), "", t]
open("docs/THIRD-PARTY.txt", "w", encoding="utf8", newline="\n").write("\n".join(out) + "\n")
print(len(packs), "packages,", len(texts), "texts")
