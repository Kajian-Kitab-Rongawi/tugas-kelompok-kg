#!/usr/bin/env sh
# Mechanical docs freshness checks:
# - no tracked path matches .gitignore (repo-authored skills are exempt)
# - relative Markdown links in Markdown files resolve
# CI runs this script; the docs-freshness-sweep skill runs it before commit.
set -eu
cd "$(dirname "$0")/.."

python3 - <<'PY'
import pathlib
import re
import subprocess
import sys

tracked = subprocess.check_output(["git", "ls-files"], text=True).splitlines()
guard = subprocess.run(
    ["git", "check-ignore", "--no-index", "--stdin"],
    input="\n".join(tracked) + "\n",
    text=True,
    capture_output=True,
)
ignored = [
    path
    for path in guard.stdout.splitlines()
    if path and not path.startswith(".agents/skills/")
]
if ignored:
    print("Tracked files matched by .gitignore:", file=sys.stderr)
    for path in ignored:
        print(f"  {path}", file=sys.stderr)
    print("Unstage them with: git rm --cached <path>", file=sys.stderr)
    sys.exit(1)

root = pathlib.Path.cwd().resolve()
files = subprocess.check_output(
    ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--", "*.md"],
    text=True,
).splitlines()
link = re.compile(r"\[[^\]]*\]\(([^)\s]+)(?:\s+[\"'][^)]*[\"'])?\)")
bad = []
for name in files:
    path = root / name
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as error:
        bad.append(f"{name}: cannot read ({error})")
        continue
    for match in link.finditer(text):
        target = match.group(1).strip("<>")
        if target.startswith(("http://", "https://", "mailto:", "#")):
            continue
        target = target.split("#", 1)[0]
        if not target:
            continue
        resolved = (path.parent / target).resolve()
        try:
            resolved.relative_to(root)
        except ValueError:
            bad.append(f"{name}: link escapes repository: {match.group(1)}")
            continue
        if not resolved.exists():
            line = text.count("\n", 0, match.start()) + 1
            bad.append(f"{name}:{line}: missing {match.group(1)}")

if bad:
    print("Broken Markdown links:", file=sys.stderr)
    for item in bad:
        print(f"  {item}", file=sys.stderr)
    sys.exit(1)
print(
    f"Checked {len(files)} Markdown files: relative links resolve; "
    f"{len(tracked)} tracked paths stay out of .gitignore."
)
PY
