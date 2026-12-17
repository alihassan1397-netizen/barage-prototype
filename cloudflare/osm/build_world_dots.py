#!/usr/bin/env python3
"""Joins the per-region results of the world build into the files the app reads worldwide.

Usage: python3 build_world_dots.py <dir with one folder per region: index.json cams.json fuel.json> <out_dir>

Writes (served at pitlean.com/osm/w/...)
  <out>/cams.json            every camera in the world: {"v":1,"t":date,"c":[[lat,lng,kind,limit|0,dir|-1], ...]}
  <out>/fuel0.json           petrol station dots for the whole globe, one per FUEL_GRID cell:
                             {"v":1,"t":date,"g":grid,"cells":["cx_cy",...],"p":[lat*100,lng*100, ...]}
  <out>/fuel/<cx>_<cy>.json  every station in one 10 degree cell (cx = (lng+180)//10, cy = (lat+90)//10):
                             {"b":[brands],"f":[[lat,lng,brandIdx,name?], ...]}
  <out>/tx/<x6>_<y6>.json    which regions hold each z11 speed limit tile inside one z6 square:
                             {"11_x_y":["region", ...], ...}  (tiles at /osm/w/r/<region>/lim/11_x_y.json)
  <out>/regions.json         {"v":1,"t":date,"z":11,"r":{"region":[w,s,e,n], ...}}
Data (c) OpenStreetMap contributors, ODbL.
"""
import json, os, sys, time

FUEL_GRID = 0.1   # degrees; the globe overview keeps one dot per cell
# camera warnings are banned or restricted there (Geofabrik country ids): no camera data at all, so no dots or alerts.
# Kuwait sits inside gcc-states and is cut out by build_osm.py's NO_CAM_BOXES.
NO_CAM_COUNTRIES = {"germany", "france", "switzerland", "liechtenstein", "cyprus", "macedonia", "north-macedonia"}


def main():
    src, out = sys.argv[1], sys.argv[2]
    stamp = time.strftime("%Y-%m-%d", time.gmtime())
    os.makedirs(os.path.join(out, "fuel"), exist_ok=True)
    os.makedirs(os.path.join(out, "tx"), exist_ok=True)
    cams, fuel, regions, tx = {}, {}, {}, {}
    z = 11
    for rid in sorted(os.listdir(src)):
        d = os.path.join(src, rid)
        try:
            idx = json.load(open(os.path.join(d, "index.json")))
        except (OSError, ValueError):
            print("missing region", rid); continue
        z = idx.get("z", z)
        if idx.get("tiles"):
            regions[rid] = idx["bbox"]
        for name in idx.get("tiles", []):
            _, x, y = name.split("_")
            key = f"{int(x) >> (z - 6)}_{int(y) >> (z - 6)}"
            tx.setdefault(key, {}).setdefault(name, []).append(rid)
        try:
            country = open(os.path.join(d, "country.txt")).read().strip()
        except OSError:
            country = rid
        try:
            for c in ([] if country in NO_CAM_COUNTRIES else json.load(open(os.path.join(d, "cams.json")))["c"]):
                cams[(round(c[0], 5), round(c[1], 5))] = c
        except (OSError, ValueError, KeyError):
            pass
        try:
            fj = json.load(open(os.path.join(d, "fuel.json")))
            B = fj["b"]
            for f in fj["f"]:
                k = (round(f[0], 4), round(f[1], 4))
                if k not in fuel or (len(f) > 3 and len(fuel[k]) < 4):
                    fuel[k] = [f[0], f[1], B[f[2]]] + ([f[3]] if len(f) > 3 else [])
        except (OSError, ValueError, KeyError):
            pass

    cl = sorted(cams.values())
    json.dump({"v": 1, "t": stamp, "c": cl}, open(os.path.join(out, "cams.json"), "w"), separators=(",", ":"))

    cells, grid = {}, {}
    for f in fuel.values():
        cells.setdefault(f"{int((f[1] + 180) // 10)}_{int((f[0] + 90) // 10)}", []).append(f)
        g = (int((f[0] + 90) // FUEL_GRID), int((f[1] + 180) // FUEL_GRID))
        if g not in grid:
            grid[g] = (round(f[0] * 100), round(f[1] * 100))
    for key, fs in cells.items():
        brands, bi, rows = [], {}, []
        for f in sorted(fs):
            b = f[2] or ""
            if b not in bi:
                bi[b] = len(brands); brands.append(b)
            rows.append([f[0], f[1], bi[b]] + f[3:])
        json.dump({"b": brands, "f": rows}, open(os.path.join(out, "fuel", key + ".json"), "w"),
                  separators=(",", ":"), ensure_ascii=False)
    flat = []
    for p in sorted(grid.values()):
        flat += p
    json.dump({"v": 1, "t": stamp, "g": FUEL_GRID, "cells": sorted(cells), "p": flat},
              open(os.path.join(out, "fuel0.json"), "w"), separators=(",", ":"))

    for key, m in tx.items():
        json.dump(m, open(os.path.join(out, "tx", key + ".json"), "w"), separators=(",", ":"))
    json.dump({"v": 1, "t": stamp, "z": z, "r": regions, "credit": "© OpenStreetMap contributors (ODbL)"},
              open(os.path.join(out, "regions.json"), "w"), separators=(",", ":"))
    kinds = [sum(1 for c in cl if c[2] == k) for k in range(4)]
    print(f"regions {len(regions)} | cameras {len(cl)} {kinds} | petrol stations {len(fuel)} in {len(cells)} cells, "
          f"{len(grid)} globe dots | speed limit tiles {sum(len(m) for m in tx.values())} in {len(tx)} squares")


if __name__ == "__main__":
    main()
