"""Build the bundled modpack fallback from public CurseForge search responses.

Input: gzipped JSON pages for gameId=432, classId=4471, pageSize=50,
sortOrder=desc, named pack025-{index}.json.gz (sortField=6) or
recent025-{index}.json.gz (sortField=3). No network or credentials required.
"""
import gzip
import json
from pathlib import Path
import re
import sys


def client_file(file, project):
    if (file.get("isServerPack") or not file.get("isAvailable")
            or file["modId"] != project or file["gameId"] != 432
            or not (file.get("downloadUrl") or "").startswith(
                ("https://edge.forgecdn.net/files/", "https://mediafilez.forgecdn.net/files/"))):
        return None
    sha = next((h["value"] for h in file["hashes"] if h["algo"] == 1), "")
    if not re.fullmatch(r"[a-fA-F0-9]{40}", sha) or not re.fullmatch(
            r"[^/\\?\x00-\x1f]{1,250}\.zip", file["fileName"], re.I):
        return None
    return [file["id"], file["fileName"], file["fileLength"], sha, file["gameVersions"],
            file["releaseType"], file["fileDate"]]


def collect(root):
    projects = {}
    for prefix, total in [("pack025", 10000), ("recent025", 6000)]:
        for index in range(0, total, 50):
            with gzip.open(root / f"{prefix}-{index}.json.gz") as stream:
                page = json.load(stream)
            if page["pagination"]["index"] != index or len(page["data"]) != 50:
                raise ValueError(f"Bad page {prefix} {index}")
            for p in page["data"]:
                if p["gameId"] != 432 or p["classId"] != 4471:
                    raise ValueError("Unexpected project class")
                pid = p["id"]
                if not p.get("allowModDistribution") or not p.get("isAvailable"):
                    projects.pop(pid, None)
                    continue
                files = [entry for f in p["latestFiles"] if (entry := client_file(f, pid))]
                files.sort(key=lambda f: f[6], reverse=True)
                icon = (p.get("logo") or {}).get("thumbnailUrl") or ""
                if not icon.startswith("https://media.forgecdn.net/avatars/"):
                    icon = ""
                if files:
                    projects[pid] = [4471, pid, p["name"], p["slug"], p["downloadCount"],
                                     files, icon, p["dateReleased"], p["dateModified"]]
    return sorted(projects.values(), key=lambda p: (-p[4], p[1]))


if __name__ == "__main__":
    rows = collect(Path(sys.argv[1]))
    print(len(rows), "unique projects")
    if len(rows) < 10000:
        raise ValueError("Incomplete modpack snapshot")
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    Path("src-tauri/src/engine/content/cf_packs.json.gz").write_bytes(gzip.compress(payload, mtime=0))
