#!/usr/bin/env python3
"""Detect slskd / Soularr upstream releases and apply a StartOS version bump.

Used by .github/workflows/upstream-check.yml. Subcommands:

  detect   Print JSON describing whether a bump is needed.
  apply    Rewrite pins, current.ts, and the version graph when needed.
  verify   Check pins, the quoted version literal, and graph consistency.
  pr-body  Write a pull-request body from the last detect JSON on stdin
           or from DETECT_JSON / a file path argument.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "startos/manifest/index.ts"
DOCKERFILE = ROOT / "soularr.Dockerfile"
CURRENT = ROOT / "startos/versions/current.ts"
VERSIONS_INDEX = ROOT / "startos/versions/index.ts"
VERSIONS_DIR = ROOT / "startos/versions"

SLSKD_REPO = "slskd/slskd"
SOULARR_REPO = "mrusse/soularr"
DOCKER_HUB_SLSKD = "https://hub.docker.com/v2/repositories/slskd/slskd/tags/{tag}"

SLSKD_TAG_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+$")
SOULARR_TAG_RE = re.compile(r"^v[0-9]+\.[0-9]+\.[0-9]+$")
COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")
PACKAGE_VERSION_RE = re.compile(r"^([0-9]+(?:\.[0-9]+)*):([0-9]+)$")
# This fork keeps downstream revisions at 100+ so they stay distinct from the
# community package line that uses :0 through :5 on the same slskd version.
FORK_REVISION_FLOOR = 100

LOCALES = ("en_US", "es_ES", "de_DE", "pl_PL", "fr_FR")


def die(message: str, code: int = 1) -> None:
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(code)


def gh_token() -> str | None:
    return os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")


def http_json(url: str, *, github: bool = False) -> Any:
    headers = {"User-Agent": "slskd-startos-upstream-check", "Accept": "application/json"}
    if github:
        headers["Accept"] = "application/vnd.github+json"
        token = gh_token()
        if token:
            headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        body = exc.read().decode(errors="replace")
        die(f"GET {url} failed: HTTP {exc.code} {body[:300]}")
    except urllib.error.URLError as exc:
        die(f"GET {url} failed: {exc}")


def github_json(path: str) -> Any:
    return http_json(f"https://api.github.com/{path.lstrip('/')}", github=True)


def github_releases(repo: str) -> list[dict[str, Any]]:
    releases: list[dict[str, Any]] = []
    page = 1
    while page <= 5:
        chunk = github_json(f"repos/{repo}/releases?per_page=100&page={page}")
        if not isinstance(chunk, list) or not chunk:
            break
        releases.extend(chunk)
        if len(chunk) < 100:
            break
        page += 1
    return releases


def latest_stable_tag(repo: str, pattern: re.Pattern[str]) -> str:
    tags = [
        rel["tag_name"]
        for rel in github_releases(repo)
        if not rel.get("draft")
        and not rel.get("prerelease")
        and isinstance(rel.get("tag_name"), str)
        and pattern.match(rel["tag_name"])
    ]
    if not tags:
        die(f"no stable release tag matching {pattern.pattern} on {repo}")
    tags.sort(key=version_key)
    return tags[-1]


def version_key(tag: str) -> tuple[int, ...]:
    core = tag[1:] if tag.startswith("v") else tag
    return tuple(int(part) for part in core.split("."))


def version_gt(left: str, right: str) -> bool:
    return version_key(left) > version_key(right)


def read(path: Path) -> str:
    return path.read_text()


def write(path: Path, text: str) -> None:
    path.write_text(text)


def pinned_slskd() -> str:
    match = re.search(r"dockerTag:\s*'slskd/slskd:([^']+)'", read(MANIFEST))
    if not match or not SLSKD_TAG_RE.match(match.group(1)):
        die("could not read a plain X.Y.Z slskd dockerTag from startos/manifest/index.ts")
    return match.group(1)


def pinned_soularr() -> str:
    match = re.search(r"^ARG SOULARR_COMMIT=([0-9a-f]{40})$", read(DOCKERFILE), re.M)
    if not match:
        die("could not read SOULARR_COMMIT from soularr.Dockerfile")
    return match.group(1)


def package_version() -> str:
    match = re.search(r"^\s*version:\s*'([^']+)',\s*$", read(CURRENT), re.M)
    if not match or not PACKAGE_VERSION_RE.match(match.group(1)):
        die("could not read a quoted X.Y.Z:N version from startos/versions/current.ts")
    return match.group(1)


def parse_package_version(version: str) -> tuple[str, int]:
    match = PACKAGE_VERSION_RE.match(version)
    if not match:
        die(f"unexpected package version {version!r}")
    return match.group(1), int(match.group(2))


def docker_hub_status(tag: str) -> dict[str, Any]:
    url = DOCKER_HUB_SLSKD.format(tag=tag)
    req = urllib.request.Request(url, headers={"User-Agent": "slskd-startos-upstream-check"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return {
                "ready": False,
                "arches": [],
                "summary": f"`slskd/slskd:{tag}` is not on Docker Hub yet. Wait for it before bumping.",
            }
        die(f"Docker Hub lookup for {tag} failed: HTTP {exc.code}")
    except urllib.error.URLError as exc:
        die(f"Docker Hub lookup for {tag} failed: {exc}")
    arches = sorted({img.get("architecture") for img in data.get("images") or [] if img.get("architecture")})
    ready = "amd64" in arches and "arm64" in arches
    if ready:
        summary = f"`slskd/slskd:{tag}` is on Docker Hub for amd64 and arm64."
    elif arches:
        summary = (
            f"`slskd/slskd:{tag}` is on Docker Hub, but only for {', '.join(arches)}. "
            "The package needs amd64 and arm64."
        )
    else:
        summary = f"`slskd/slskd:{tag}` is on Docker Hub, but no architectures were listed."
    return {"ready": ready, "arches": arches, "summary": summary}


def soularr_relation(pinned: str, latest_commit: str) -> str:
    if pinned == latest_commit:
        return "identical"
    data = github_json(f"repos/{SOULARR_REPO}/compare/{pinned}...{latest_commit}")
    status = data.get("status")
    if status not in {"identical", "behind", "ahead", "diverged"}:
        die(f"unexpected Soularr compare status {status!r}")
    return status


def soularr_watch(pinned: str, latest_commit: str) -> list[str]:
    if pinned == latest_commit:
        return []
    data = github_json(f"repos/{SOULARR_REPO}/compare/{pinned}...{latest_commit}")
    watched = []
    for entry in data.get("files") or []:
        name = entry.get("filename") or ""
        if name in {"soularr.py", "requirements.txt"} or name.endswith("/soularr.py"):
            watched.append(name)
    return watched


def release_url(repo: str, tag: str) -> str:
    return f"https://github.com/{repo}/releases/tag/{tag}"


def release_body(repo: str, tag: str) -> str:
    data = github_json(f"repos/{repo}/releases/tags/{tag}")
    body = (data.get("body") or "").strip()
    return body or "(no release notes)"


def branch_exists(branch: str) -> bool:
    repo = os.environ.get("GITHUB_REPOSITORY")
    if repo:
        result = subprocess.run(
            ["git", "ls-remote", "--exit-code", "--heads", "origin", branch],
            cwd=ROOT,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        return result.returncode == 0
    result = subprocess.run(
        ["git", "show-ref", "--verify", "--quiet", f"refs/heads/{branch}"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return result.returncode == 0


def open_pr_exists(branch: str) -> bool:
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not repo or not gh_token():
        return False
    pulls = github_json(f"repos/{repo}/pulls?state=open&head={repo.split('/')[0]}:{branch}&per_page=10")
    return bool(pulls)


def next_package_version(current: str, slskd_bump: bool, new_slskd: str) -> str:
    upstream, revision = parse_package_version(current)
    if slskd_bump:
        if not version_gt(new_slskd, upstream) and new_slskd != upstream:
            die(f"refusing to move slskd from {upstream} back to {new_slskd}")
        return f"{new_slskd}:{FORK_REVISION_FLOOR}"
    return f"{upstream}:{revision + 1}"


def branch_name(slskd_tag: str | None, soularr_tag: str | None) -> str:
    parts = ["upstream"]
    if slskd_tag:
        parts.append(f"slskd-{slskd_tag}")
    if soularr_tag:
        parts.append(f"soularr-{soularr_tag}")
    return "-".join(parts)


def detect() -> dict[str, Any]:
    current_slskd = pinned_slskd()
    current_soularr = pinned_soularr()
    current_pkg = package_version()
    pkg_upstream, pkg_revision = parse_package_version(current_pkg)
    if pkg_upstream != current_slskd:
        die(
            f"package version {current_pkg} does not match slskd pin {current_slskd}; "
            "fix the pins before opening an upstream bump"
        )

    latest_slskd = latest_stable_tag(SLSKD_REPO, SLSKD_TAG_RE)
    latest_soularr = latest_stable_tag(SOULARR_REPO, SOULARR_TAG_RE)
    latest_soularr_commit = github_json(f"repos/{SOULARR_REPO}/commits/{latest_soularr}")["sha"]
    if not COMMIT_RE.match(latest_soularr_commit):
        die(f"bad Soularr commit {latest_soularr_commit!r}")

    slskd_newer = version_gt(latest_slskd, current_slskd)
    docker = docker_hub_status(latest_slskd) if slskd_newer else {
        "ready": True,
        "arches": ["amd64", "arm64"],
        "summary": f"slskd is already pinned at {current_slskd}.",
    }
    slskd_bump = slskd_newer and docker["ready"]

    relation = soularr_relation(current_soularr, latest_soularr_commit)
    soularr_bump = relation in {"ahead", "diverged"}

    skip_reasons: list[str] = []
    if slskd_newer and not docker["ready"]:
        skip_reasons.append(docker["summary"])
    if not slskd_bump and not soularr_bump:
        if not slskd_newer:
            skip_reasons.append(f"slskd is already at {current_slskd}.")
        if not soularr_bump:
            skip_reasons.append(
                f"Soularr pin {current_soularr[:7]} is already at {latest_soularr} ({relation})."
            )

    new_pkg = current_pkg
    branch = ""
    if slskd_bump or soularr_bump:
        new_pkg = next_package_version(current_pkg, slskd_bump, latest_slskd)
        branch = branch_name(latest_slskd if slskd_bump else None, latest_soularr if soularr_bump else None)
        if branch_exists(branch):
            skip_reasons.append(f"Branch {branch} already exists.")
        elif open_pr_exists(branch):
            skip_reasons.append(f"An open pull request already uses {branch}.")

    skip = (not slskd_bump and not soularr_bump) or any(
        reason.startswith("Branch ") or reason.startswith("An open pull request")
        for reason in skip_reasons
    )
    # A missing Docker Hub image skips only the slskd half. Soularr can still bump.
    if slskd_newer and not docker["ready"] and not soularr_bump:
        skip = True

    title_bits = []
    if slskd_bump:
        title_bits.append(f"slskd {latest_slskd}")
    if soularr_bump:
        title_bits.append(f"Soularr {latest_soularr}")
    title = "Update " + " and ".join(title_bits) if title_bits else "Upstream is current"

    return {
        "skip": skip,
        "skip_reasons": skip_reasons,
        "branch": branch,
        "title": title,
        "current": {
            "package": current_pkg,
            "revision": pkg_revision,
            "slskd": current_slskd,
            "soularr_commit": current_soularr,
        },
        "latest": {
            "slskd": latest_slskd,
            "soularr": latest_soularr,
            "soularr_commit": latest_soularr_commit,
        },
        "slskd": {
            "bump": slskd_bump,
            "newer": slskd_newer,
            "docker": docker,
            "release_url": release_url(SLSKD_REPO, latest_slskd),
        },
        "soularr": {
            "bump": soularr_bump,
            "relation": relation,
            "release_url": release_url(SOULARR_REPO, latest_soularr),
            "watch": soularr_watch(current_soularr, latest_soularr_commit) if soularr_bump else [],
        },
        "next_package": new_pkg,
    }


def migration_is_empty(source: str) -> bool:
    if re.search(r"migrations:\s*\{[^}]*other\s*:", source, re.S):
        return False
    up = re.search(r"up:\s*async\s*(?:\([^)]*\))?\s*=>\s*\{(.*?)\}\s*,\s*down:", source, re.S)
    if not up:
        return False
    return up.group(1).strip() == ""


def version_export_name(version: str) -> str:
    return "v_" + version.replace(".", "_").replace(":", "_").replace("-", "_")


def version_filename(version: str) -> str:
    return "v" + version.replace(":", "_") + ".ts"


def archive_current_if_needed() -> None:
    source = read(CURRENT)
    if migration_is_empty(source):
        return
    version = package_version()
    filename = version_filename(version)
    export = version_export_name(version)
    dest = VERSIONS_DIR / filename
    if dest.exists():
        die(f"{dest.relative_to(ROOT)} already exists; cannot archive {version}")
    archived = source.replace("export const current =", f"export const {export} =", 1)
    if archived == source:
        die("could not rename the current export while archiving the outgoing version")
    write(dest, archived)

    index = read(VERSIONS_INDEX)
    import_line = f"import {{ {export} }} from './{filename[:-3]}'\n"
    if import_line not in index:
        # Insert after the current import.
        if "import { current } from './current'\n" not in index:
            die("could not find the current import in startos/versions/index.ts")
        index = index.replace(
            "import { current } from './current'\n",
            "import { current } from './current'\n" + import_line,
            1,
        )
    other = re.search(r"other:\s*\[(.*?)\]", index, re.S)
    if not other:
        die("could not find the version graph other[] list")
    existing = other.group(1).strip()
    if export not in existing:
        new_other = f"{export}, {existing}" if existing else export
        index = index[: other.start(1)] + new_other + index[other.end(1) :]
    write(VERSIONS_INDEX, index)

    fresh = """import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: 'VERSION_PLACEHOLDER',
  releaseNotes: {
    en_US: '',
    es_ES: '',
    de_DE: '',
    pl_PL: '',
    fr_FR: '',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
"""
    write(CURRENT, fresh)


def ts_single_quote(text: str) -> str:
    return "'" + text.replace("\\", "\\\\").replace("'", "\\'") + "'"


def release_notes(info: dict[str, Any]) -> dict[str, str]:
    bits_en = []
    bits_es = []
    bits_de = []
    bits_pl = []
    bits_fr = []
    if info["slskd"]["bump"]:
        tag = info["latest"]["slskd"]
        bits_en.append(f"slskd {tag}")
        bits_es.append(f"slskd {tag}")
        bits_de.append(f"slskd {tag}")
        bits_pl.append(f"slskd {tag}")
        bits_fr.append(f"slskd {tag}")
    if info["soularr"]["bump"]:
        tag = info["latest"]["soularr"]
        bits_en.append(f"Soularr {tag}")
        bits_es.append(f"Soularr {tag}")
        bits_de.append(f"Soularr {tag}")
        bits_pl.append(f"Soularr {tag}")
        bits_fr.append(f"Soularr {tag}")
    joined_en = " and ".join(bits_en)
    return {
        "en_US": (
            f"Updates {joined_en}. Placeholder notes from the daily upstream check; "
            "replace them after reading UPDATING.md and the upstream release notes."
        ),
        "es_ES": (
            f"Actualiza {' y '.join(bits_es)}. Notas provisionales de la comprobación diaria; "
            "sustitúyalas después de leer UPDATING.md y las notas de la versión original."
        ),
        "de_DE": (
            f"Aktualisiert {' und '.join(bits_de)}. Platzhaltertext der täglichen Upstream-Prüfung; "
            "nach dem Lesen von UPDATING.md und den Upstream-Hinweisen ersetzen."
        ),
        "pl_PL": (
            f"Aktualizuje {' i '.join(bits_pl)}. Tymczasowe uwagi z codziennego sprawdzenia; "
            "zastąp je po przeczytaniu UPDATING.md i uwag wydania źródłowego."
        ),
        "fr_FR": (
            f"Met à jour {' et '.join(bits_fr)}. Notes provisoires de la vérification quotidienne ; "
            "remplacez-les après avoir lu UPDATING.md et les notes de version d'origine."
        ),
    }


def replace_release_notes(source: str, notes: dict[str, str]) -> str:
    block = "  releaseNotes: {\n" + "".join(
        f"    {locale}:\n      {ts_single_quote(notes[locale])},\n" for locale in LOCALES
    ) + "  },"
    updated, count = re.subn(
        r"  releaseNotes: \{.*?\n  \},",
        block,
        source,
        count=1,
        flags=re.S,
    )
    if count != 1:
        die("could not replace releaseNotes in startos/versions/current.ts")
    return updated


def apply(info: dict[str, Any] | None = None) -> dict[str, Any]:
    info = info or detect()
    if info["skip"]:
        print(json.dumps(info, indent=2))
        return info

    archive_current_if_needed()

    if info["slskd"]["bump"]:
        manifest = read(MANIFEST)
        updated, count = re.subn(
            r"dockerTag:\s*'slskd/slskd:[^']+'",
            f"dockerTag: 'slskd/slskd:{info['latest']['slskd']}'",
            manifest,
            count=1,
        )
        if count != 1:
            die("could not update the slskd dockerTag")
        write(MANIFEST, updated)

    if info["soularr"]["bump"]:
        docker = read(DOCKERFILE)
        updated, count = re.subn(
            r"^ARG SOULARR_COMMIT=[0-9a-f]{40}$",
            f"ARG SOULARR_COMMIT={info['latest']['soularr_commit']}",
            docker,
            count=1,
            flags=re.M,
        )
        if count != 1:
            die("could not update SOULARR_COMMIT")
        write(DOCKERFILE, updated)

    current = read(CURRENT)
    updated, count = re.subn(
        r"^(\s*version:\s*)'[^']+'(,)\s*$",
        rf"\1'{info['next_package']}'\2",
        current,
        count=1,
        flags=re.M,
    )
    if count != 1:
        die("could not update the package version")
    write(CURRENT, replace_release_notes(updated, release_notes(info)))
    verify(info)
    print(json.dumps(info, indent=2))
    return info


def verify(info: dict[str, Any] | None = None) -> None:
    current_pkg = package_version()
    slskd = pinned_slskd()
    soularr = pinned_soularr()
    upstream, revision = parse_package_version(current_pkg)
    if upstream != slskd:
        die(f"package upstream {upstream} does not match slskd pin {slskd}")
    if revision < FORK_REVISION_FLOOR:
        die(f"package revision {revision} is below this fork's floor of {FORK_REVISION_FLOOR}")
    if not COMMIT_RE.match(soularr):
        die("SOULARR_COMMIT is not a full commit hash")

    current = read(CURRENT)
    if not re.search(r"export const current = VersionInfo\.of\(", current):
        die("current.ts must export current")
    if "version: `" in current or "version: \"" in current:
        die("version must stay a single-quoted string literal")
    for locale in LOCALES:
        if f"{locale}:" not in current:
            die(f"releaseNotes is missing {locale}")

    index = read(VERSIONS_INDEX)
    if "import { current } from './current'" not in index:
        die("versions/index.ts must import current")
    if "current," not in index and "current\n" not in index:
        die("version graph must include current")

    if info:
        if info["slskd"]["bump"] and slskd != info["latest"]["slskd"]:
            die("slskd pin was not updated")
        if info["soularr"]["bump"] and soularr != info["latest"]["soularr_commit"]:
            die("Soularr pin was not updated")
        if current_pkg != info["next_package"]:
            die(f"package version is {current_pkg}, expected {info['next_package']}")

    # Historical files listed in other[] must exist and export the matching name.
    for match in re.finditer(r"import \{ (v_[A-Za-z0-9_]+) \} from '\./([^']+)'", index):
        export, rel = match.group(1), match.group(2)
        path = VERSIONS_DIR / f"{rel}.ts"
        if not path.exists():
            die(f"version graph imports missing file {path.relative_to(ROOT)}")
        if f"export const {export} =" not in read(path):
            die(f"{path.relative_to(ROOT)} does not export {export}")
        if export not in index:
            die(f"{export} is imported but not listed in the version graph")


def clip(text: str, limit: int = 4000) -> str:
    text = text.strip()
    if len(text) <= limit:
        return text
    return text[: limit - 20].rstrip() + "\n\n…(truncated)"


def pr_body(info: dict[str, Any], *, build_line: str) -> str:
    lines = [
        "The daily upstream check found a newer release. This branch updates the pins and "
        f"advances the package version from `{info['current']['package']}` to `{info['next_package']}`.",
        "",
        "Nothing merges or publishes by itself. Review the upstream notes, follow "
        "[UPDATING.md](../blob/" + info["branch"] + "/UPDATING.md), then merge. "
        "**Tag and Release** publishes after the version lands on `master`.",
        "",
    ]
    if info["slskd"]["bump"]:
        tag = info["latest"]["slskd"]
        lines += [
            f"## slskd [{tag}]({info['slskd']['release_url']})",
            "",
            f"Moves `images.slskd.source.dockerTag` from `slskd/slskd:{info['current']['slskd']}` "
            f"to `slskd/slskd:{tag}`.",
            "",
            info["slskd"]["docker"]["summary"],
            "",
            "Read the release notes for changes to `slskd.yml` keys or API key roles the package relies on.",
            "",
            "<details><summary>slskd release notes</summary>",
            "",
            clip(release_body(SLSKD_REPO, tag)),
            "",
            "</details>",
            "",
        ]
    elif info["slskd"]["newer"]:
        lines += [
            f"## slskd {info['latest']['slskd']} is out, but the image is not ready",
            "",
            info["slskd"]["docker"]["summary"],
            "",
        ]
    if info["soularr"]["bump"]:
        tag = info["latest"]["soularr"]
        watch = info["soularr"]["watch"] or ["none"]
        lines += [
            f"## Soularr [{tag}]({info['soularr']['release_url']})",
            "",
            f"Moves `SOULARR_COMMIT` from `{info['current']['soularr_commit']}` "
            f"to `{info['latest']['soularr_commit']}`.",
            "",
            "Changed upstream since our pin, in the files UPDATING.md says to read:",
            "",
            "```",
            "\n".join(watch),
            "```",
            "",
            "<details><summary>Soularr release notes</summary>",
            "",
            clip(release_body(SOULARR_REPO, tag)),
            "",
            "</details>",
            "",
        ]
    lines += [
        "## Version graph",
        "",
        f"`startos/versions/current.ts` is now `{info['next_package']}` with placeholder notes in all five locales. "
        "A new slskd release resets this fork's revision to `100`. A Soularr-only bump raises the revision by one. "
        "If the outgoing `current.ts` carried a migration, that version was archived into `startos/versions/` and `other`.",
        "",
        "## Build",
        "",
        "A push or pull request created with `GITHUB_TOKEN` does not start `pull_request` workflows, "
        "so this check starts **Build** on the branch with `workflow_dispatch`. "
        f"{build_line} "
        "A personal access token is only needed if you want the pull request's own `pull_request` checks to run "
        "without that dispatch. After merge, **Tag and Release** builds and publishes the new version.",
        "",
        "Do not merge until the `.s9pk` build succeeds and the package has been checked on a box.",
        "",
    ]
    return "\n".join(lines)


def load_info(argv: list[str]) -> dict[str, Any]:
    if argv:
        return json.loads(Path(argv[0]).read_text())
    raw = os.environ.get("DETECT_JSON")
    if raw:
        return json.loads(raw)
    if not sys.stdin.isatty():
        return json.loads(sys.stdin.read())
    die("pass detect JSON as a file, DETECT_JSON, or stdin")


def main(argv: list[str]) -> None:
    if len(argv) < 2 or argv[1] in {"-h", "--help"}:
        print(__doc__.strip())
        raise SystemExit(0)
    command = argv[1]
    if command == "detect":
        info = detect()
        json.dump(info, sys.stdout, indent=2)
        sys.stdout.write("\n")
        output = os.environ.get("GITHUB_OUTPUT")
        if output:
            with open(output, "a", encoding="utf-8") as handle:
                handle.write(f"skip={'true' if info['skip'] else 'false'}\n")
                handle.write(f"branch={info['branch']}\n")
                handle.write(f"title={info['title']}\n")
                handle.write(f"next_package={info['next_package']}\n")
        return
    if command == "apply":
        apply()
        return
    if command == "verify":
        info = None
        if len(argv) > 2 or os.environ.get("DETECT_JSON"):
            info = load_info(argv[2:])
        verify(info)
        print("version pins and graph look consistent")
        return
    if command == "pr-body":
        info = load_info(argv[2:])
        build_line = os.environ.get("BUILD_LINE", "Build was started on this branch.")
        sys.stdout.write(pr_body(info, build_line=build_line))
        return
    die(f"unknown command {command}")


if __name__ == "__main__":
    main(sys.argv)
