"""Counts how often ordinary public files get a "look first" finding.

    python tools/measure.py PROGRAM FOLDER

FOLDER holds clones of public repositories, one in each sub-folder. Nothing in them is run.
A skill is a folder with a SKILL.md. READMEs are counted one by one.
"""
import collections, json, os, subprocess, sys

program, root = os.path.abspath(sys.argv[1]), sys.argv[2]
for repo in sorted(os.listdir(root)):
    top = os.path.join(root, repo)
    git = lambda *a: subprocess.run(["git", "-C", top, *a], capture_output=True, text=True).stdout.strip()
    print(git("remote", "get-url", "origin"), git("rev-parse", "HEAD")[:12])
units = {"skills": [], "readmes": []}
for folder, dirs, files in os.walk(root):
    if ".git" in dirs:
        dirs.remove(".git")
    units["readmes"] += [os.path.join(folder, f) for f in files if f.lower().startswith("readme") and f.lower().endswith(".md")]
    if "SKILL.md" in files and not any(folder.startswith(s + os.sep) for s in units["skills"]):
        units["skills"].append(folder)
for kind, paths in units.items():
    reports = []
    for path in paths:
        p = subprocess.run([program, "--json", path], capture_output=True)
        if p.returncode not in (0, 1, 3):
            sys.exit(f"exit code {p.returncode}: {path}")
        reports.append(json.loads(p.stdout))
    some = [r for r in reports if r["look_first"]]
    rules = collections.Counter(k for r in some for k, v in r["rules"].items() if v["count"])
    print(f"{kind}: {len(some)} of {len(reports)} with something to look at first;",
          f"{sum(not r['complete'] for r in reports)} not fully read")
    print("   ", ", ".join(f"{k} {n}" for k, n in rules.most_common()))
    if len(sys.argv) > 3:
        json.dump(reports, open(f"{sys.argv[3]}-{kind}.json", "w"))
