#!/usr/bin/env python3
"""Splits the world into Geofabrik extracts small enough for one GitHub Actions runner, and packs them into jobs.

Usage: python3 world_plan.py > plan.json        (prints {"jobs": [{"n": 0, "r": "id|url|country ..."}, ...], ...})

Starts from Geofabrik's top regions (continents + Russia). A region bigger than SPLIT bytes is replaced by its
sub-regions (countries, then states), leaving out Geofabrik's overlapping groups (DACH, Alps, US-Midwest ...).
Then the regions are packed into jobs of at most JOB bytes, biggest first, at most MAX_JOBS jobs.
"""
import json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

INDEX = "https://download.geofabrik.de/index-v1-nogeom.json"
SPLIT = 1_600_000_000   # bigger extracts are split into their sub-regions (memory + time on a 16 GB runner)
JOB = 2_600_000_000     # downloaded bytes per job (several small regions share one job)
MAX_JOBS = 200
# Geofabrik groups that overlap regions we already take one by one
GROUPS = {"alps", "dach", "britain-and-ireland", "us-midwest", "us-northeast", "us-pacific", "us-south", "us-west",
          "us/midwest", "us/northeast", "us/pacific", "us/south", "us/west"}
UA = {"User-Agent": "pitlean-osm-build/1 (GitHub Actions, weekly)"}


def get_json(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120) as r:
        return json.load(r)


def size_of(u):
    for _ in range(4):
        try:
            req = urllib.request.Request(u, method="HEAD", headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return int(r.headers.get("Content-Length") or 0)
        except Exception as e:   # noqa: BLE001
            err = e
    print("HEAD failed", u, err, file=sys.stderr)
    return 0


def main():
    feats = [f["properties"] for f in get_json(INDEX)["features"]]
    by_id = {p["id"]: p for p in feats}
    kids = {}
    for p in feats:
        if p.get("parent"):
            kids.setdefault(p["parent"], []).append(p["id"])
    sizes = {}

    def sizes_for(ids):
        todo = [i for i in ids if i not in sizes and by_id[i].get("urls", {}).get("pbf")]
        with ThreadPoolExecutor(16) as ex:
            for i, s in zip(todo, ex.map(lambda i: size_of(by_id[i]["urls"]["pbf"]), todo)):
                sizes[i] = s

    def iso(i):
        return set(by_id[i].get("iso3166-1:alpha2") or [])

    def children(i):
        ks = [k for k in kids.get(i, []) if k not in GROUPS]
        # a child that only bundles countries its siblings already cover one by one is a group too
        single = set()
        for k in ks:
            if len(iso(k)) == 1:
                single |= iso(k)
        return [k for k in ks if not (len(iso(k)) > 1 and iso(k) <= single)]

    todo = [p["id"] for p in feats if not p.get("parent")]
    regions = []
    while todo:
        sizes_for(todo)
        nxt = []
        for i in todo:
            ch = children(i)
            if sizes.get(i, 0) > SPLIT and ch:
                nxt += ch
            elif by_id[i].get("urls", {}).get("pbf"):
                regions.append(i)
        todo = nxt
    # the same file listed twice (a region with two parents) is built once
    seen, uniq = set(), []
    for i in regions:
        u = by_id[i]["urls"]["pbf"]
        if u not in seen:
            seen.add(u); uniq.append(i)
    uniq.sort(key=lambda i: -sizes.get(i, 0))
    jobs = []
    for i in uniq:
        s = sizes.get(i, 0) or 50_000_000
        for j in jobs:
            if j["b"] + s <= JOB:
                j["b"] += s; j["ids"].append(i); break
        else:
            jobs.append({"b": s, "ids": [i]})
    if len(jobs) > MAX_JOBS:   # never expected; merge the smallest jobs so the matrix fits
        jobs.sort(key=lambda j: j["b"])
        while len(jobs) > MAX_JOBS:
            a = jobs.pop(0); jobs[0]["ids"] += a["ids"]; jobs[0]["b"] += a["b"]
    def country(i):   # the region right below a continent (camera data is left out for some countries)
        while by_id[i].get("parent") and by_id[by_id[i]["parent"]].get("parent"):
            i = by_id[i]["parent"]
        return i.replace("/", "_")
    out = {"jobs": [{"n": n, "r": " ".join(i.replace("/", "_") + "|" + by_id[i]["urls"]["pbf"] + "|" + country(i)
                                           for i in j["ids"])}
                    for n, j in enumerate(jobs)],
           "regions": len(uniq), "bytes": sum(sizes.get(i, 0) for i in uniq)}
    print(f"{len(uniq)} regions, {out['bytes'] / 1e9:.1f} GB in {len(jobs)} jobs", file=sys.stderr)
    for j in jobs:
        print(f"  {j['b'] / 1e9:5.2f} GB  {' '.join(j['ids'])}", file=sys.stderr)
    json.dump(out, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
