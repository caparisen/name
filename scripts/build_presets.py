# -*- coding: utf-8 -*-
"""从语料生成 src/presets.json（名字 -> 出处）。

规则见仓库根目录 AGENTS.md。改动语料后直接重跑本脚本：
    python scripts/build_presets.py

每本书的结果缓存在 scripts/cache/，文件大小和修改时间不变时不会重扫。
新增一本书只需在 scripts/corpus.manifest.json 里加一条，然后重跑。
"""
import glob
import hashlib
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(ROOT, "corpus.manifest.json")
CACHE = os.path.join(ROOT, "cache")
OUT = os.path.join(ROOT, "..", "src", "presets.json")
POOL = os.path.join(ROOT, "..", "src", "pool.js")

SPLIT = re.compile(r"[，。；！？：、\n\r\t（）《》「」“”…—·]")

TIER_NAME = {0: "连用", 1: "同句", 2: "邻句"}


def load_json(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return json.loads(raw.decode(enc))
        except Exception:
            continue
    return None


def clauses_of(text):
    return [p.strip() for p in SPLIT.split(text) if len(p.strip()) >= 2]


def units_json(data):
    out = []

    def walk(o, ctx):
        if isinstance(o, dict):
            c2 = dict(ctx)
            for k in ("title", "chapter", "section", "author", "rhythmic"):
                v = o.get(k)
                if isinstance(v, str) and v.strip():
                    c2[k] = v.strip()
            ps = o.get("paragraphs") or o.get("content")
            if isinstance(ps, list) and ps and all(isinstance(x, str) for x in ps):
                title = c2.get("title") or c2.get("rhythmic") or c2.get("chapter", "")
                out.append((title, c2.get("author", ""), ps))
            for v in o.values():
                walk(v, c2)
        elif isinstance(o, list):
            for v in o:
                walk(v, ctx)

    walk(data, {})
    return out


def units_text(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            text = raw.decode(enc)
            break
        except Exception:
            text = None
    if text is None:
        return []
    blocks = [b.strip() for b in re.split(r"\n\s*\n", text) if len(b.strip()) >= 6]
    return [("", "", blocks)]


def load_pool():
    raw = open(POOL, encoding="utf-8").read().strip()
    if raw.startswith("export default"):
        raw = raw[len("export default"):]
    pool = json.loads(raw.strip().rstrip(";"))
    return {r[0]: r[1] for r in pool}  # char -> element


CACHE_VERSION = "2"


def book_signature(files):
    h = hashlib.sha1(CACHE_VERSION.encode("utf-8"))
    for f in files:
        st = os.stat(f)
        h.update(("%s:%d:%d;" % (os.path.basename(f), st.st_size, int(st.st_mtime))).encode("utf-8"))
    return h.hexdigest()[:16]


def scan_book(files, parser, chars):
    """返回 {name: [tier, title, author, line]}"""
    best = {}

    def consider(name, tier, title, author, line):
        cur = best.get(name)
        if cur is None or (tier, len(line)) < (cur[0], len(cur[3])):
            best[name] = [tier, title, author, line]

    for path in files:
        units = units_json(load_json(path)) if parser == "json" else units_text(path)
        for title, author, paragraphs in units:
            seq = []
            for p in paragraphs:
                seq.extend(clauses_of(p))
            if not seq:
                continue
            # 单句内
            for cl in seq:
                present = [ch for ch in dict.fromkeys(cl) if ch in chars]
                if len(present) < 2:
                    continue
                for a in present:
                    for b in present:
                        if a == b:
                            continue
                        if (a + b) in cl:
                            consider(a + b, 0, title, author, cl)
                        else:
                            consider(a + b, 1, title, author, cl)
            # 相邻两句
            for i in range(len(seq) - 1):
                left = [ch for ch in dict.fromkeys(seq[i]) if ch in chars]
                right = [ch for ch in dict.fromkeys(seq[i + 1]) if ch in chars]
                if not left or not right:
                    continue
                line = seq[i] + "，" + seq[i + 1]
                for a in left:
                    for b in right:
                        if a == b:
                            continue
                        consider(a + b, 2, title, author, line)
                        consider(b + a, 2, title, author, line)
    return best


def main():
    manifest = load_json(MANIFEST)
    corpus = os.path.normpath(os.path.join(ROOT, manifest["corpusDir"]))
    chars = load_pool()
    os.makedirs(CACHE, exist_ok=True)

    results = {}
    stats = []
    for entry in manifest["books"]:
        book = entry["book"]
        files = []
        for pattern in entry["files"]:
            files.extend(sorted(glob.glob(os.path.join(corpus, pattern))))
        if not files:
            stats.append((book, 0, "missing"))
            continue
        sig = book_signature(files)
        cache_path = os.path.join(CACHE, book + ".json")
        data = None
        if os.path.exists(cache_path):
            try:
                cached = load_json(cache_path)
                if cached and cached.get("sig") == sig:
                    data = cached["matches"]
            except Exception:
                data = None
        hit = data is not None
        if data is None:
            data = scan_book(files, entry["parser"], chars)
            with io.open(cache_path, "w", encoding="utf-8") as f:
                f.write(json.dumps({"sig": sig, "matches": data}, ensure_ascii=False))
        results[book] = data
        stats.append((book, len(data), "cache" if hit else "scan"))

    rank = {e["book"]: e["rank"] for e in manifest["books"]}
    merged = {}
    for book, matches in results.items():
        r = rank[book]
        for name, (tier, title, author, line) in matches.items():
            if len(name) != 2:
                continue
            ea, eb = chars.get(name[0]), chars.get(name[1])
            if not ea or not eb or name[0] == name[1]:
                continue
            if not ((ea == "f" and eb == "m") or (ea == "m" and eb == "f") or (ea == "m" and eb == "m")):
                continue
            # 质量门：连用不限；同句只收 rank<=31（到全宋词）；邻句只收 rank<=29（到宋词三百首）
            if tier == 1 and r > 31:
                continue
            if tier == 2 and r > 29:
                continue
            cur = merged.get(name)
            key = (tier, r, len(line))
            if cur is None or key < cur[0]:
                merged[name] = (key, [book, title, author, line, TIER_NAME[tier]])

    presets = {name: v[1] for name, v in sorted(merged.items())}
    with io.open(OUT, "w", encoding="utf-8") as f:
        f.write(json.dumps(presets, ensure_ascii=False, separators=(",", ":")))

    tier_count = {}
    for v in presets.values():
        tier_count[v[4]] = tier_count.get(v[4], 0) + 1
    print("books:", len(results), "names:", len(presets), "tiers:", tier_count)
    print("size KB:", round(os.path.getsize(OUT) / 1024, 1))
    for book, n, how in stats:
        print("  %-12s %6d  %s" % (book, n, how))


if __name__ == "__main__":
    main()
