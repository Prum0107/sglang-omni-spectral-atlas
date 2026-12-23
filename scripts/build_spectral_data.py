#!/usr/bin/env python3
"""Build assets/data/spectral_atlas.js from the local bare clone of sgl-project/sglang-omni
and cached GitHub API metadata."""

from __future__ import annotations

import json
import math
import re
import subprocess
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / ".cache"
REPO_DIR = CACHE_DIR / "sglang-omni.git"
OUT_JS = ROOT / "assets" / "data" / "spectral_atlas.js"

BANDS = [
    {
        "idx": 0,
        "key": "pipeline",
        "nm": "656.3",
        "line": "H-α",
        "en": "Pipeline & Serving",
        "zh": "管线与服务核心",
        "color": "#F05252",
        "lightColor": "#C83333",
        "freq": 220.0,
    },
    {
        "idx": 1,
        "key": "models",
        "nm": "610.2",
        "line": "Ca-I",
        "en": "Omni & Unified Models",
        "zh": "全模态与统一模型",
        "color": "#F58231",
        "lightColor": "#C75B12",
        "freq": 261.63,
    },
    {
        "idx": 2,
        "key": "speech_audio",
        "nm": "589.6",
        "line": "Na-D",
        "en": "Speech, TTS/ASR & Kernels",
        "zh": "语音 TTS/ASR 与算子",
        "color": "#EAB308",
        "lightColor": "#A17404",
        "freq": 293.66,
    },
    {
        "idx": 3,
        "key": "mlx",
        "nm": "546.1",
        "line": "Hg-e",
        "en": "Apple MLX",
        "zh": "Apple Silicon (MLX)",
        "color": "#22C55E",
        "lightColor": "#15803D",
        "freq": 329.63,
    },
    {
        "idx": 4,
        "key": "hardware",
        "nm": "501.8",
        "line": "Fe-II",
        "en": "Multi-HW & Router",
        "zh": "多硬件平台与路由",
        "color": "#06B6D4",
        "lightColor": "#0E7490",
        "freq": 392.0,
    },
    {
        "idx": 5,
        "key": "voxt",
        "nm": "486.1",
        "line": "H-β",
        "en": "Voxt Ecosystem",
        "zh": "Voxt 客户端生态",
        "color": "#3B82F6",
        "lightColor": "#1D4ED8",
        "freq": 440.0,
    },
    {
        "idx": 6,
        "key": "tests_ci",
        "nm": "434.0",
        "line": "H-γ",
        "en": "Tests, Bench & CI",
        "zh": "测试、基准与 CI",
        "color": "#818CF8",
        "lightColor": "#4F46E5",
        "freq": 493.88,
    },
    {
        "idx": 7,
        "key": "docs_misc",
        "nm": "410.2",
        "line": "H-δ",
        "en": "Docs & Playground",
        "zh": "文档、示例与工具",
        "color": "#C084FC",
        "lightColor": "#7E22CE",
        "freq": 587.33,
    },
]

BAND_INDEX = {b["key"]: b["idx"] for b in BANDS}

ROLES = {
    "polymath": {
        "en": "Omni Polymath",
        "zh": "全光谱架构师",
        "tagEn": "Bridges 4+ spectral bands across runtime, models, and platforms",
        "tagZh": "横跨 4 个以上模块光谱，打通多阶段运行时与生态",
    },
    "pipeline": {
        "en": "Pipeline Architect",
        "zh": "管线调度师",
        "tagEn": "Shapes multi-stage scheduling, relay transport, and serving APIs",
        "tagZh": "构建多阶段调度、张量中继与服务接口核心",
    },
    "models": {
        "en": "Omni Modeler",
        "zh": "全模态模型拓荒者",
        "tagEn": "Brings omni-modal, voicechat, music, and unified foundation models online",
        "tagZh": "推动全模态、对话语音、音乐与统一大模型落地",
    },
    "speech_audio": {
        "en": "Speech & Kernel Artisan",
        "zh": "语音与算子匠人",
        "tagEn": "Crafts TTS/ASR models, audio pipelines, custom kernels, and decoders",
        "tagZh": "打磨 TTS/ASR 模型、音频处理链路与自定义算子",
    },
    "mlx": {
        "en": "Apple MLX Specialist",
        "zh": "Apple MLX 专家",
        "tagEn": "Brings native unified-memory multimodal inference to Apple Silicon",
        "tagZh": "在 Apple Silicon 打造原生 MLX 多模态推理后端",
    },
    "hardware": {
        "en": "Hardware & Router Pioneer",
        "zh": "异构硬件先驱",
        "tagEn": "Expands SGLang-Omni across ROCm, NPU, XPU, MUSA, and distributed routing",
        "tagZh": "拓展 ROCm / NPU / XPU / MUSA 多硬件适配与路由",
    },
    "voxt": {
        "en": "Voxt Ecosystem Builder",
        "zh": "Voxt 生态构建者",
        "tagEn": "Turns omni inference into daily real-time voice interaction software",
        "tagZh": "把实时多模态推理打磨成日常可用的语音交互产品",
    },
    "tests_ci": {
        "en": "CI & Benchmark Sentinel",
        "zh": "测试与基准守望者",
        "tagEn": "Guards correctness, multi-GPU CI stability, and latency benchmarks",
        "tagZh": "守护正确性测试、多硬件 CI 与性能基准线",
    },
    "docs_misc": {
        "en": "Atlas Chronicler",
        "zh": "文档与生态记录者",
        "tagEn": "Illuminates onboarding guides, examples, playground apps, and tooling",
        "tagZh": "完善文档指南、使用示例、Playground 与研发工具",
    },
}

TIERS = [
    {"id": "O", "en": "Hypergiant", "zh": "O 型 · 超巨星", "min": 76, "color": "#F8FAFC"},
    {"id": "B", "en": "Blue Giant", "zh": "B 型 · 蓝巨星", "min": 60, "color": "#60A5FA"},
    {"id": "A", "en": "Brilliant", "zh": "A 型 · 亮白星", "min": 46, "color": "#34D399"},
    {"id": "F", "en": "Luminous", "zh": "F 型 · 炽光星", "min": 33, "color": "#FBBF24"},
    {"id": "G", "en": "Solar", "zh": "G 型 · 主序星", "min": 20, "color": "#FB923C"},
    {"id": "K", "en": "Spark", "zh": "K 型 · 启明星", "min": 0, "color": "#F472B6"},
]

BOT_PATTERNS = (
    "[bot]",
    "dependabot",
    "github-actions",
    "pre-commit-ci",
    "renovate",
    "copilot",
    "claude",
    "anthropic.com",
    "sglang-bot",
)

NOISE_PREFIXES = (
    "Voxt/testdata/",
    "Voxt/third_party/",
    "Voxt/LICENSES/",
    "sglang_omni/vendor/",
)

NOISE_SUFFIXES = (
    "go.sum",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "uv.lock",
)


def git_cmd(*args: str) -> str:
    return subprocess.check_output(
        ["git", f"--git-dir={REPO_DIR}", *args],
        text=True,
        errors="replace",
    )


SPEECH_MODEL_KEYWORDS = (
    "tts",
    "asr",
    "sovits",
    "zonos",
    "cosyvoice",
    "transcribe",
    "whisper",
    "diarize",
    "fishaudio_s2",
    "speech",
    "moss",
    "vocoder",
)


def classify_band(path: str, subject: str = "") -> int:
    lower = path.lower()
    if "mlx" in lower:
        return BAND_INDEX["mlx"]
    if subject and "[mlx]" in subject.lower() and path.startswith((".github/", "docs/")):
        return BAND_INDEX["mlx"]
    if path.startswith("Voxt/"):
        return BAND_INDEX["voxt"]
    if (
        path.startswith("sglang_omni_router/")
        or path.startswith("sglang_omni/platforms/")
        or path.startswith("sglang_omni/mps/")
        or path.startswith("docker/")
        or (path.startswith("pyproject_") and path.endswith(".toml"))
    ):
        return BAND_INDEX["hardware"]
    if path.startswith("sglang_omni/models/"):
        parts = path.split("/")
        model_dir = parts[2].lower() if len(parts) >= 3 else ""
        if any(kw in model_dir for kw in SPEECH_MODEL_KEYWORDS):
            return BAND_INDEX["speech_audio"]
        return BAND_INDEX["models"]
    if path.startswith(
        (
            "sglang_omni/audio/",
            "sglang_omni/preprocessing/",
            "sglang_omni/kernels/",
            "sglang_omni/modules/",
            "sglang_omni/sampling/",
            "sglang_omni/speculative/",
            "sglang_omni/native_generation/",
            "sglang_omni/vendor/",
        )
    ):
        return BAND_INDEX["speech_audio"]
    if path.startswith("sglang_omni/"):
        return BAND_INDEX["pipeline"]
    if path.startswith(("tests/", "benchmarks/", ".github/")):
        return BAND_INDEX["tests_ci"]
    return BAND_INDEX["docs_misc"]


def is_noise_path(path: str) -> bool:
    return path.startswith(NOISE_PREFIXES) or path.endswith(NOISE_SUFFIXES)


def top_dir_of(path: str) -> str:
    parts = path.split("/")
    if len(parts) == 1:
        return parts[0]
    if parts[0] in ("sglang_omni", "Voxt", "tests", "sglang_omni_mlx") and len(parts) >= 3:
        return f"{parts[0]}/{parts[1]}"
    return parts[0]


def is_bot(login: str, name: str = "", email: str = "") -> bool:
    blob = f"{login} {name} {email}".lower()
    return any(p in blob for p in BOT_PATTERNS)


def parse_maintainers() -> tuple[set[str], set[str], dict[str, str]]:
    text = git_cmd("show", "main:MAINTAINERS.md")
    leads: set[str] = set()
    maintainers: set[str] = set()
    name_to_login: dict[str, str] = {}
    section = ""
    for line in text.splitlines():
        if line.startswith("## "):
            section = line[3:].strip().lower()
            continue
        m = re.search(r"-\s+(.+?)\s+\(\[@([A-Za-z0-9_-]+)\]", line)
        if m:
            display_name, login = m.group(1).strip(), m.group(2).strip()
            name_to_login[display_name.lower()] = login
            if "lead" in section:
                leads.add(login)
            else:
                maintainers.add(login)
    return leads, maintainers, name_to_login


def parse_codeowners() -> dict[str, list[str]]:
    text = git_cmd("show", "main:.github/CODEOWNERS")
    owners: dict[str, list[str]] = defaultdict(list)
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        pattern = parts[0]
        for token in parts[1:]:
            if token.startswith("@"):
                owners[token[1:]].append(pattern)
    return dict(owners)


def extract_noreply_login(email: str) -> str | None:
    m = re.match(r"^(?:\d+\+)?([A-Za-z0-9-]+)@users\.noreply\.github\.com$", email.lower())
    return m.group(1) if m else None


def normalize_rename_path(raw_path: str) -> str:
    # Handle git numstat renames like "a/{old => new}/b" or "old => new"
    if " => " not in raw_path:
        return raw_path
    if "{" in raw_path and "}" in raw_path:
        return re.sub(r"\{[^{}]*? => ([^{}]*?)\}", r"\1", raw_path)
    return raw_path.split(" => ")[-1].strip()


def derive_symbol(login: str) -> str:
    clean = re.sub(r"[^A-Za-z]", "", login)
    if not clean:
        clean = re.sub(r"[^A-Za-z0-9]", "", login) or "Om"
    if len(clean) == 1:
        return clean.upper()
    # Prefer first letter + next uppercase letter (camelCase), else first 2 letters
    caps = [c for c in clean[1:] if c.isupper()]
    second = caps[0].lower() if caps else clean[1].lower()
    return clean[0].upper() + second


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 1.0
    s = sorted(values)
    k = (len(s) - 1) * pct
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return max(1.0, float(s[int(k)]))
    return max(1.0, float(s[f] + (s[c] - s[f]) * (k - f)))


def assign_tier(score: float) -> str:
    for t in TIERS:
        if score >= t["min"]:
            return t["id"]
    return "K"


def name_slug(raw: str) -> str:
    return re.sub(r"[\s_-]+", "", raw.lower())


def pick_primary_band(
    band_affinity: list[float],
    band_touches: list[int],
    codeowner_paths: list[str],
) -> int:
    total = sum(band_affinity)
    if total == 0:
        return BAND_INDEX["docs_misc"]
    core_total = sum(band_affinity[:6])
    for pattern in codeowner_paths:
        clean_pat = pattern.lstrip("/")
        if clean_pat and clean_pat != "*":
            owner_band = classify_band(clean_pat)
            if owner_band < 6 and core_total > 0 and (band_affinity[owner_band] / core_total) >= 0.2:
                return owner_band
    support = band_affinity[BAND_INDEX["tests_ci"]] + band_affinity[BAND_INDEX["docs_misc"]]
    core_best = max(range(6), key=lambda i: (band_affinity[i], band_touches[i]))
    if band_affinity[core_best] > 0 and (support / total) < 0.78:
        return core_best
    return max(range(len(band_affinity)), key=lambda i: (band_affinity[i], band_touches[i]))


def assign_role(band_counts: list[int], active_bands: int, commits: int, primary_band: int) -> str:
    if active_bands >= 4 and commits >= 15:
        total = sum(band_counts) or 1
        top_share = max(band_counts) / total
        if top_share < 0.72:
            return "polymath"
    return BANDS[primary_band]["key"]


def build_milestones(d0: date) -> list[dict]:
    releases = json.loads((CACHE_DIR / "releases.json").read_text(encoding="utf-8"))
    picked: list[dict] = [
        {
            "date": d0.isoformat(),
            "day": 0,
            "tag": "Genesis",
            "en": "Initial commit & SHM control/data plane",
            "zh": "创世提交与共享内存控制/数据面启动",
        }
    ]
    # Keep major SGLang-Omni releases + major Voxt milestones
    interesting = {"0.1.0", "v0.1.4", "v0.1.8", "v0.2.0", "voxt-v2.0.0", "voxt-v2.2.0", "v0.3.0"}
    by_tag = {r["tag_name"]: r for r in releases}
    for tag in sorted(interesting, key=lambda t: by_tag[t]["published_at"] if t in by_tag else "9999"):
        if tag not in by_tag:
            continue
        r = by_tag[tag]
        pub = r["published_at"][:10]
        dt = date.fromisoformat(pub)
        title = (r.get("name") or tag).strip()
        picked.append(
            {
                "date": pub,
                "day": max(0, (dt - d0).days),
                "tag": tag,
                "en": title,
                "zh": title,
            }
        )
    picked.sort(key=lambda x: x["day"])
    return picked


def main() -> None:
    repo_meta = json.loads((CACHE_DIR / "repo_meta.json").read_text(encoding="utf-8"))
    commit_logins = json.loads((CACHE_DIR / "commit_logins.json").read_text(encoding="utf-8"))
    leads, maintainers, maintainer_names = parse_maintainers()
    codeowners = parse_codeowners()

    # Build canonical casing map (GitHub logins are case-insensitive)
    canonical_login: dict[str, str] = {}
    for login in leads | maintainers | set(codeowners.keys()):
        canonical_login[login.lower()] = login

    leads_l = {x.lower() for x in leads}
    maintainers_l = {x.lower() for x in maintainers}
    codeowners_l = {k.lower(): v for k, v in codeowners.items()}

    # Build secondary email/name -> verified login lookup from commit_logins
    email_to_login: dict[str, str] = {}
    name_to_login: dict[str, str] = dict(maintainer_names)
    slug_candidates: dict[str, set[str]] = defaultdict(set)
    for login in leads | maintainers | set(codeowners.keys()):
        s = name_slug(login)
        if len(s) >= 4:
            slug_candidates[s].add(login)
    for info in commit_logins.values():
        login = info.get("login")
        if not login or info.get("type") == "Bot":
            continue
        canonical_login[login.lower()] = login
        s_login = name_slug(login)
        if len(s_login) >= 4:
            slug_candidates[s_login].add(login)
        if info.get("email"):
            email_to_login[info["email"].lower()] = login
        if info.get("name"):
            name_to_login.setdefault(info["name"].lower(), login)
            s_name = name_slug(info["name"])
            if len(s_name) >= 4:
                slug_candidates[s_name].add(login)
    slug_to_login: dict[str, str] = {
        s: next(iter(logins)) for s, logins in slug_candidates.items() if len(logins) == 1
    }

    def canon(raw_login: str) -> str:
        low = raw_login.lower()
        if low in canonical_login:
            return canonical_login[low]
        canonical_login[low] = raw_login
        return raw_login

    # Parse first-parent git log with numstat and commit body (for Co-authored-by)
    sep = "\x1e"
    fmt = f"{sep}%H%x1f%aI%x1f%an%x1f%ae%x1f%s%x1f%b%x1f"
    raw_log = git_cmd("log", "--first-parent", "--reverse", f"--format={fmt}", "--numstat", "main")
    entries = [e for e in raw_log.split(sep) if e.strip()]

    # Live file stats on HEAD
    alive_files = git_cmd("ls-tree", "-r", "--name-only", "main").splitlines()
    band_files_alive = [0] * len(BANDS)
    alive_clean_count = 0
    for f in alive_files:
        if not is_noise_path(f):
            band_files_alive[classify_band(f)] += 1
            alive_clean_count += 1

    # Count total alive clean lines (fast git grep / cat-file via wc? Use git ls-files check on blob sizes or exact line count on non-binary)
    # Count exact text lines on HEAD excluding noise paths
    head_sha = git_cmd("rev-parse", "main").strip()

    # Parse every commit chronologically
    commits_parsed = []
    for entry in entries:
        fields = entry.split("\x1f")
        if len(fields) < 7:
            continue
        sha, iso_date, an, ae, subject, body, numstat_raw = fields[:7]
        commit_date = date.fromisoformat(iso_date[:10])

        # Resolve primary GitHub login
        api_info = commit_logins.get(sha, {})
        login = api_info.get("login")
        if api_info.get("type") == "Bot":
            continue
        if not login:
            login = (
                extract_noreply_login(ae)
                or email_to_login.get(ae.lower())
                or name_to_login.get(an.lower())
                or an.strip().replace(" ", "-")
            )
        if is_bot(login, an, ae):
            continue
        login = canon(login)

        # Co-authors
        coauthors: list[str] = []
        for m in re.finditer(r"Co-authored-by:\s*([^<\n]+?)\s*<([^>\n]+)>", body, re.IGNORECASE):
            cname, cemail = m.group(1).strip(), m.group(2).strip().lower()
            clogin = (
                extract_noreply_login(cemail)
                or email_to_login.get(cemail)
                or name_to_login.get(cname.lower())
                or slug_to_login.get(name_slug(cname))
            )
            if clogin and not is_bot(clogin, cname, cemail):
                clogin = canon(clogin)
                if clogin.lower() != login.lower():
                    coauthors.append(clogin)

        # Parse numstat lines
        file_changes: list[tuple[str, int, int, int, bool]] = []
        for line in numstat_raw.splitlines():
            line = line.strip()
            if not line or "\t" not in line:
                continue
            parts = line.split("\t")
            if len(parts) < 3:
                continue
            a_str, d_str, raw_path = parts[0], parts[1], parts[2]
            path = normalize_rename_path(raw_path)
            added = int(a_str) if a_str.isdigit() else 0
            deleted = int(d_str) if d_str.isdigit() else 0
            b_idx = classify_band(path, subject)
            noise = is_noise_path(path)
            file_changes.append((path, added, deleted, b_idx, noise))

        commits_parsed.append(
            {
                "sha": sha,
                "date": commit_date,
                "login": login,
                "coauthors": coauthors,
                "subject": subject.strip(),
                "files": file_changes,
            }
        )

    d0 = commits_parsed[0]["date"]
    d1 = commits_parsed[-1]["date"]
    total_days = (d1 - d0).days
    week_count = (total_days // 7) + 1

    # Aggregate per contributor + chronological timeline
    people_acc: dict[str, dict] = {}
    join_order_counter = 0
    seen_files_ever: set[str] = set()
    band_files_total: list[set[str]] = [set() for _ in BANDS]
    band_commits_total = [0] * len(BANDS)
    band_added_ever = [0] * len(BANDS)
    band_deleted_ever = [0] * len(BANDS)

    # Daily cumulative snapshots for replay
    daily_commits: Counter[int] = Counter()
    daily_band_commits: dict[int, list[int]] = defaultdict(lambda: [0] * len(BANDS))
    daily_new_contributors: Counter[int] = Counter()

    for c in commits_parsed:
        day_idx = (c["date"] - d0).days
        week_idx = min(week_count - 1, day_idx // 7)
        daily_commits[day_idx] += 1

        clean_files = [fc for fc in c["files"] if not fc[4]]
        effective_files = clean_files if clean_files else c["files"]

        commit_bands: Counter[int] = Counter()
        for path, added, deleted, b_idx, noise in effective_files:
            seen_files_ever.add(path)
            if not noise:
                band_files_total[b_idx].add(path)
                band_added_ever[b_idx] += added
                band_deleted_ever[b_idx] += deleted
            commit_bands[b_idx] += 1

        if commit_bands:
            dom_band = commit_bands.most_common(1)[0][0]
            daily_band_commits[day_idx][dom_band] += 1
            for bi in commit_bands:
                band_commits_total[bi] += 1

        commit_band_total = sum(commit_bands.values())

        # Credit primary author (full stats) and co-authors (commit + band touch credit)
        all_actors = [(c["login"], True)] + [(co, False) for co in dict.fromkeys(c["coauthors"])]
        for actor_login, is_primary in all_actors:
            if actor_login not in people_acc:
                join_order_counter += 1
                daily_new_contributors[day_idx] += 1
                people_acc[actor_login] = {
                    "login": actor_login,
                    "joinOrder": join_order_counter,
                    "firstDate": c["date"],
                    "lastDate": c["date"],
                    "firstDay": day_idx,
                    "genesisSha": c["sha"],
                    "genesisMsg": c["subject"],
                    "commits": 0,
                    "added": 0,
                    "deleted": 0,
                    "filesTouched": set(),
                    "bandTouches": [0] * len(BANDS),
                    "bandCommits": [0] * len(BANDS),
                    "bandAffinity": [0.0] * len(BANDS),
                    "weeks": [0] * week_count,
                    "dirs": Counter(),
                }
            acc = people_acc[actor_login]
            acc["commits"] += 1
            acc["lastDate"] = max(acc["lastDate"], c["date"])
            acc["weeks"][week_idx] += 1

            for bi, b_cnt in commit_bands.items():
                acc["bandCommits"][bi] += 1
                acc["bandAffinity"][bi] += b_cnt / commit_band_total

            for path, added, deleted, b_idx, noise in effective_files:
                acc["filesTouched"].add(path)
                acc["bandTouches"][b_idx] += 1
                acc["dirs"][top_dir_of(path)] += 1
                if is_primary and not noise:
                    acc["added"] += added
                    acc["deleted"] += deleted

            # If a commit had 0 numstat lines (e.g. empty merge), credit docs_misc gently
            if not effective_files:
                acc["bandTouches"][BAND_INDEX["docs_misc"]] += 1
                acc["bandCommits"][BAND_INDEX["docs_misc"]] += 1
                acc["bandAffinity"][BAND_INDEX["docs_misc"]] += 1.0

    # Compute score anchors (P99)
    all_commits_vals = [p["commits"] for p in people_acc.values()]
    all_flux_vals = [p["added"] + 0.5 * p["deleted"] for p in people_acc.values()]
    all_files_vals = [len(p["filesTouched"]) for p in people_acc.values()]
    all_weeks_vals = [sum(1 for w in p["weeks"] if w > 0) for p in people_acc.values()]

    anchors = {
        "commitsP99": round(percentile(all_commits_vals, 0.99), 1),
        "fluxP99": round(percentile(all_flux_vals, 0.99), 1),
        "filesP99": round(percentile(all_files_vals, 0.99), 1),
        "weeksP99": round(percentile(all_weeks_vals, 0.99), 1),
    }

    # Build final contributor records
    records = []
    for login, acc in people_acc.items():
        commits = acc["commits"]
        files_count = len(acc["filesTouched"])
        flux = acc["added"] + 0.5 * acc["deleted"]
        active_weeks = sum(1 for w in acc["weeks"] if w > 0)
        band_touches = acc["bandTouches"]
        band_commits = acc["bandCommits"]
        band_affinity = acc["bandAffinity"]
        active_bands = sum(1 for v in band_touches if v > 0)
        login_l = login.lower()
        owner_paths = codeowners_l.get(login_l, [])
        primary_band = pick_primary_band(band_affinity, band_touches, owner_paths)

        s_lum = 25.0 * min(1.0, math.log1p(commits) / math.log1p(anchors["commitsP99"]))
        s_flux = 25.0 * min(1.0, math.log1p(flux) / math.log1p(anchors["fluxP99"]))
        s_disp = 18.0 * min(1.0, math.log1p(files_count) / math.log1p(anchors["filesP99"])) + 7.0 * (
            active_bands / len(BANDS)
        )
        s_pers = 25.0 * min(1.0, math.log1p(active_weeks) / math.log1p(anchors["weeksP99"]))
        total_score = round(s_lum + s_flux + s_disp + s_pers, 1)

        tier = assign_tier(total_score)
        role = assign_role(band_touches, active_bands, commits, primary_band)

        badges: list[str] = []
        if login_l in leads_l:
            badges.append("lead")
        elif login_l in maintainers_l:
            badges.append("maintainer")
        if login_l in codeowners_l:
            badges.append("codeowner")
        if acc["firstDay"] <= 30:
            badges.append("genesis")
        if active_bands >= 4:
            badges.append("multiband")
        if active_weeks >= 12:
            badges.append("sustained")

        records.append(
            {
                "login": login,
                "symbol": derive_symbol(login),
                "joinOrder": acc["joinOrder"],
                "firstDay": acc["firstDay"],
                "firstDate": acc["firstDate"].isoformat(),
                "lastDate": acc["lastDate"].isoformat(),
                "tier": tier,
                "score": total_score,
                "axes": [round(s_lum, 1), round(s_flux, 1), round(s_disp, 1), round(s_pers, 1)],
                "role": role,
                "primaryBand": primary_band,
                "commits": commits,
                "files": files_count,
                "added": acc["added"],
                "deleted": acc["deleted"],
                "activeWeeks": active_weeks,
                "activeBands": active_bands,
                "bandTouches": band_touches,
                "bandCommits": band_commits,
                "weeks": acc["weeks"],
                "topDirs": [d for d, _ in acc["dirs"].most_common(4)],
                "badges": badges,
                "codeownerPaths": owner_paths,
                "genesisSha": acc["genesisSha"][:8],
                "genesisMsg": acc["genesisMsg"][:120],
            }
        )

    # Sort by score desc, commits desc, joinOrder asc
    records.sort(key=lambda r: (-r["score"], -r["commits"], r["joinOrder"]))
    for idx, rec in enumerate(records, start=1):
        rec["rank"] = idx

    # Compute exact total clean lines on HEAD (non-binary) per band
    empty_tree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
    head_numstat = git_cmd("diff", "--no-renames", "--numstat", empty_tree, "main").splitlines()
    lines_alive_clean = 0
    band_lines_alive = [0] * len(BANDS)
    for line in head_numstat:
        parts = line.split("\t")
        if len(parts) >= 3 and parts[0].isdigit() and not is_noise_path(parts[2]):
            loc = int(parts[0])
            lines_alive_clean += loc
            band_lines_alive[classify_band(parts[2])] += loc

    # Band aggregates
    bands_out = []
    for b in BANDS:
        i = b["idx"]
        members = [r for r in records if r["primaryBand"] == i]
        touched_by = sorted(
            [r for r in records if r["bandTouches"][i] > 0],
            key=lambda r: (-r["bandCommits"][i], -r["bandTouches"][i], -r["score"]),
        )
        bands_out.append(
            {
                **b,
                "filesAlive": band_files_alive[i],
                "filesEver": len(band_files_total[i]),
                "linesAlive": band_lines_alive[i],
                "commits": band_commits_total[i],
                "addedEver": band_added_ever[i],
                "deletedEver": band_deleted_ever[i],
                "primaryCount": len(members),
                "contributors": len(touched_by),
                "topLogins": [r["login"] for r in touched_by[:10]],
            }
        )

    # Tier counts
    tier_counts = Counter(r["tier"] for r in records)
    tiers_out = [{**t, "count": tier_counts[t["id"]]} for t in TIERS]

    # Cumulative timeline (1 point per day from d0 to d1)
    timeline = []
    cum_c = 0
    cum_p = 0
    cum_b = [0] * len(BANDS)
    for day_i in range(total_days + 1):
        cum_c += daily_commits[day_i]
        cum_p += daily_new_contributors[day_i]
        if day_i in daily_band_commits:
            for bi in range(len(BANDS)):
                cum_b[bi] += daily_band_commits[day_i][bi]
        timeline.append(
            [
                day_i,
                (d0 + timedelta(days=day_i)).isoformat(),
                cum_c,
                cum_p,
                list(cum_b),
            ]
        )

    payload = {
        "meta": {
            "repo": "sgl-project/sglang-omni",
            "starsLive": repo_meta["stargazers_count"],
            "forksLive": repo_meta["forks_count"],
            "commits": len(commits_parsed),
            "contributors": len(records),
            "filesAliveClean": alive_clean_count,
            "filesAliveAll": len(alive_files),
            "linesAliveClean": lines_alive_clean,
            "head": head_sha,
            "headShort": head_sha[:8],
            "d0": d0.isoformat(),
            "d1": d1.isoformat(),
            "totalDays": total_days,
            "weekCount": week_count,
            "maintainersCount": len(leads) + len(maintainers),
            "scoreAnchors": anchors,
        },
        "bands": bands_out,
        "roles": ROLES,
        "tiers": tiers_out,
        "milestones": build_milestones(d0),
        "timeline": timeline,
        "people": records,
    }

    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    js_content = "window.OMNI_SPECTRAL_ATLAS = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT_JS.write_text(js_content, encoding="utf-8")

    print(f"Wrote {OUT_JS} ({len(js_content)/1024:.1f} KB)")
    print(f"Repo snapshot: stars={payload['meta']['starsLive']}, commits={payload['meta']['commits']}, contributors={payload['meta']['contributors']}, cleanLOC={lines_alive_clean:,}")
    print("Tier distribution:", {t["id"]: t["count"] for t in tiers_out})
    print("Band primary / total contributors:")
    for b in bands_out:
        print(f"  {b['nm']}nm {b['key']:14s} primary={b['primaryCount']:3d}  total={b['contributors']:3d}  top={b['topLogins'][:3]}")
    print("Top 10 contributors:")
    for r in records[:10]:
        print(f"  #{r['rank']:3d} [{r['tier']}] {r['score']:5.1f}  @{r['login']:20s} ({r['symbol']})  commits={r['commits']:3d}  bands={r['activeBands']}  badges={r['badges']}")
    # Print Shawn's own record if present
    for r in records:
        if r["login"].lower() == "prum0107":
            print("\nVerified @Prum0107 record:", json.dumps({k: v for k, v in r.items() if k != "weeks"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
