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
POOL = os.path.join(ROOT, "..", "src", "pool.ts")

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
    return [p.strip() for p in SPLIT.split(text) if 2 <= len(p.strip()) <= 40]


NARR = set("的了着道说曰云便却都就又把被将给对从向与和同及并且但因为所以如果时们你他她它这那怎什")

IDIOMS = None


def load_idioms(corpus):
    global IDIOMS
    if IDIOMS is not None:
        return IDIOMS
    path = os.path.join(corpus, "idiom.json")
    words = set()
    data = load_json(path) if os.path.exists(path) else None
    if isinstance(data, list):
        for row in data:
            w = row.get("word") if isinstance(row, dict) else None
            if isinstance(w, str) and len(w) == 4:
                words.add(w)
    IDIOMS = words
    return words


def novel_seq(text, idioms):
    """只保留韵文（连续 4 句以上五/七言）和四字成语、歇后语。"""
    s = re.sub(r"[\s　]", "", text)
    parts = re.split(r"([，。；！？：、．])", s)
    cls, buf = [], ""
    for p in parts:
        if p and re.fullmatch(r"[，。；！？：、．]", p):
            cls.append(buf)
            buf = ""
        else:
            buf += p or ""
    if buf:
        cls.append(buf)
    cls = [c.strip() for c in cls]
    bad = set("“”‘’「」『』《》") | {'"', "'"}
    cls = ["" if (set(c) & bad) else c for c in cls]

    keep, adj = set(), set()
    n = len(cls)
    i = 0
    while i < n:
        if len(cls[i]) in (5, 7) and not (set(cls[i]) & NARR):
            j = i
            while j < n and len(cls[j]) in (5, 7) and not (set(cls[j]) & NARR):
                j += 1
            if j - i >= 4:
                for k in range(i, j):
                    keep.add(k)
                for k in range(i, j - 1):
                    adj.add(k)
            i = j
        else:
            i += 1

    for k, c in enumerate(cls):
        if c in idioms:
            keep.add(k)

    order = sorted(keep)
    pos = {old: new for new, old in enumerate(order)}
    seq = [cls[old] for old in order]
    allowed = set()
    for old in adj:
        if old in pos and (old + 1) in pos:
            allowed.add(pos[old])
    return seq, allowed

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
    raw = open(POOL, encoding="utf-8").read()
    assignment = raw.index("const pool")
    start = raw.index("[", raw.index("=", assignment))
    end = raw.index("];", start)
    pool = json.loads(raw[start:end + 1])
    return {r[0]: r[1] for r in pool}  # char -> element


CACHE_VERSION = "3"
MAX_ENTRIES = 3


def book_signature(files, parser=""):
    h = hashlib.sha1(CACHE_VERSION.encode("utf-8"))
    h.update(parser.encode("utf-8"))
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

    idioms = load_idioms(os.path.normpath(os.path.join(ROOT, "..", ".corpus"))) if parser == "novel" else None
    for path in files:
        if parser == "novel":
            raw = open(path, "rb").read()
            for enc in ("utf-8-sig", "utf-8", "gb18030"):
                try:
                    text = raw.decode(enc)
                    break
                except Exception:
                    text = ""
            seq, adj = novel_seq(text, idioms)
            units = [("", "", None)]
        else:
            units = units_json(load_json(path)) if parser == "json" else units_text(path)
        for title, author, paragraphs in units:
            if parser != "novel":
                seq = []
                for p in paragraphs:
                    seq.extend(clauses_of(p))
                adj = None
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
                if adj is not None and i not in adj:
                    continue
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
        sig = book_signature(files, entry.get("parser", ""))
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
            merged.setdefault(name, []).append(((tier, r, len(line)), [book, title, author, line, TIER_NAME[tier]]))

    presets = {}
    for name, lst in sorted(merged.items()):
        lst.sort(key=lambda x: x[0])
        out, seen = [], set()
        for k, e in lst:
            if e[0] in seen:
                continue
            seen.add(e[0])
            out.append(e)
            if len(out) >= MAX_ENTRIES:
                break
        presets[name] = out
    with io.open(OUT, "w", encoding="utf-8") as f:
        f.write(json.dumps(presets, ensure_ascii=False, separators=(",", ":")))

    tier_count = {}
    for v in presets.values():
        k = v[0][4]
        tier_count[k] = tier_count.get(k, 0) + 1
    print("books:", len(results), "names:", len(presets), "tiers:", tier_count)
    print("size KB:", round(os.path.getsize(OUT) / 1024, 1))
    for book, n, how in stats:
        print("  %-12s %6d  %s" % (book, n, how))


if __name__ == "__main__":
    main()
