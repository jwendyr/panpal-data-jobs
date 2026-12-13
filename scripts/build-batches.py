#!/usr/bin/env python3
"""Owner tool: build data/jobs/<job>/input/batch-NNN.json from raw D1 exports.

Raw exports (JSON arrays of recipe rows, ordered by view_count DESC, id ASC):
  raw/en-*.json  published recipes WITH a photo that are in the English catalog
  raw/tr-*.json  published recipes WITH a photo that are NOT in the English catalog
  raw/np-*.json  published recipes WITHOUT a photo
Usage: python3 scripts/build-batches.py <raw_dir>
"""
import glob, html, json, os, re, sys

RAW = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SIZES = {"tools": 250, "translate": 250, "ingredients": 250, "tagging": 250, "photos": 50, "restyle": 50}
ORDER = "view_count DESC, recipe_id ASC"


def load(prefix):
    rows = []
    for f in sorted(glob.glob(os.path.join(RAW, prefix + "-*.json"))):
        rows += json.load(open(f))
    return rows


def js(s):
    try:
        v = json.loads(s) if isinstance(s, str) else s
        return v if isinstance(v, list) else []
    except Exception:
        return []


def ings(r):
    out = []
    for i in js(r["ingredients"]):
        out.append({"amount": str(i.get("amount", "") or ""), "unit": str(i.get("unit", "") or ""), "name": str(i.get("name", "") or "")})
    return out


def steps(r):
    out = []
    for s in js(r["steps"]):
        out.append(s.get("text", "") if isinstance(s, dict) else str(s))
    return out


def src(r):
    return {"source_name": r["source_site"], "source_url": r["source_url"]}


def title(r):
    return r["title_en"] or r["title"]


def key_ingredients(r):
    names = []
    for i in ings(r):
        n = html.unescape(i["name"])
        n = re.sub(r"\([^)]*\)", "", n).split(":")[0].split(",")[0].split(" or ")[0].replace("*", "")
        n = re.sub(r"^[\d\s/.\u00bc-\u00be-]+", "", n).strip().lower()
        n = re.sub(r"\s+", " ", n)
        if n and n not in names and len(n) < 40:
            names.append(n)
        if len(names) >= 8:
            break
    return names


def rec(job, r):
    d = {"recipe_id": r["id"], "slug": r["slug"], "title": title(r)}
    d.update(src(r))
    d["servings"] = r["servings"]
    d["view_count"] = r["view_count"]
    if job == "tools":
        d["ingredients"] = ings(r)
        d["steps"] = steps(r)
    elif job == "ingredients":
        d["ingredients"] = ings(r)
    elif job == "tagging":
        d["description"] = r["description_en"] or r["description"]
        d["prep_time_min"] = r["prep_time_min"]
        d["cook_time_min"] = r["cook_time_min"]
        d["total_time_min"] = r["total_time_min"]
        d["difficulty"] = {"mudah": "beginner", "sedang": "intermediate", "sulit": "advanced"}.get(r["difficulty"])
        d["nutrition_per_serving"] = {k: r[k] for k in ("calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "sodium_mg", "sugar_g")}
        d["ingredients"] = ings(r)
        d["steps"] = steps(r)
    elif job == "translate":
        d["title"] = r["title_en"] or r["title"]
        d["origin"] = r["origin"]
        d["title_original"] = r["title"]
        d["description_original"] = r["description"]
        d["description_en_existing"] = r["description_en"]
        d["ingredients"] = ings(r)
        d["steps"] = steps(r)
    elif job == "photos":
        d["title_original"] = r["title"]
        d["language"] = r["lang"]
        d["description"] = r["description_en"] or r["description"]
        d["ingredients"] = ings(r)
        d["steps"] = steps(r)
    elif job == "restyle":
        d = {"recipe_id": r["id"], "slug": r["slug"], "title": title(r)}
        d.update(src(r))
        d["view_count"] = r["view_count"]
        d["reference_url"] = r["image_url"]
        d["key_ingredients"] = key_ingredients(r)
    return d


def write(job, rows):
    size = SIZES[job]
    outdir = os.path.join(ROOT, "data/jobs", job, "input")
    os.makedirs(outdir, exist_ok=True)
    n = 0
    for b in range(0, len(rows), size):
        n += 1
        name = "batch-%03d" % n
        chunk = rows[b:b + size]
        head = {"job": job, "batch": name, "count": len(chunk), "order": ORDER, "generated": "2026-12-13"}
        with open(os.path.join(outdir, name + ".json"), "w") as f:
            f.write(json.dumps(head, ensure_ascii=False)[:-1] + ',"recipes":[\n')
            f.write(",\n".join(json.dumps(rec(job, r), ensure_ascii=False, separators=(",", ":")) for r in chunk))
            f.write("\n]}\n")
    print(job, len(rows), "recipes", n, "batches of", size)


en, tr, np_ = load("en"), load("tr"), load("np")
pilot = {r["recipe_id"] for r in json.load(open(os.path.join(ROOT, "data/reference/pilot-recipe-tools.json")))["recipes"]}
key = lambda r: (-(r["view_count"] or 0), r["id"])
write("tools", [r for r in en if r["id"] not in pilot])
write("ingredients", en)
write("tagging", en)
write("translate", tr)
write("photos", np_)
write("restyle", sorted(en + tr, key=key))
