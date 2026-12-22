#!/usr/bin/env python3
"""Fetch verified GitHub metadata, star timestamps, commit author logins, and releases
for sgl-project/sglang-omni into .cache/ using the authenticated `gh` CLI."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

REPO = "sgl-project/sglang-omni"
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache"


def gh_api_json(endpoint: str, extra_args: list[str] | None = None) -> object:
    cmd = ["gh", "api", endpoint]
    if extra_args:
        cmd.extend(extra_args)
    out = subprocess.check_output(cmd, text=True)
    return json.loads(out)


def gh_api_paginated(endpoint: str, accept: str | None = None) -> list[dict]:
    cmd = ["gh", "api", "--paginate", "--slurp", endpoint]
    if accept:
        cmd.extend(["-H", f"Accept: {accept}"])
    out = subprocess.check_output(cmd, text=True)
    pages = json.loads(out)
    items: list[dict] = []
    for page in pages:
        items.extend(page)
    return items


def main() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Fetching repo metadata for {REPO}...")
    repo_meta = gh_api_json(f"repos/{REPO}")
    (CACHE_DIR / "repo_meta.json").write_text(json.dumps(repo_meta, indent=2), encoding="utf-8")

    print("Fetching releases...")
    releases = gh_api_paginated(f"repos/{REPO}/releases?per_page=100")
    (CACHE_DIR / "releases.json").write_text(json.dumps(releases, indent=2), encoding="utf-8")
    print(f"  releases: {len(releases)}")

    print("Fetching commit -> GitHub login map across main...")
    raw_commits = gh_api_paginated(f"repos/{REPO}/commits?sha=main&per_page=100")
    commit_logins: dict[str, dict[str, str | None]] = {}
    for c in raw_commits:
        author = c.get("author") or {}
        commit_author = (c.get("commit") or {}).get("author") or {}
        commit_logins[c["sha"]] = {
            "login": author.get("login"),
            "type": author.get("type"),
            "name": commit_author.get("name"),
            "email": commit_author.get("email"),
        }
    (CACHE_DIR / "commit_logins.json").write_text(
        json.dumps(commit_logins, indent=2), encoding="utf-8"
    )
    print(f"  commits mapped: {len(commit_logins)}")


if __name__ == "__main__":
    main()
