"""Read-only development graph CLI; Python 3.10+, no dependencies."""
import argparse, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"(?:[A-Z0-9]|%2D|%25)+(?:-(?:[A-Z0-9]|%2D|%25)+)+")
DONE = {"verified", "approved"}

def load(root):
    nodes = {}
    for path in sorted((root / "control/design-units").glob("*.json")):
        for n in json.loads(path.read_text(encoding="utf-8"))["units"]:
            key = n["id"]
            if key in nodes:
                raise ValueError("duplicate: " + key)
            nodes[key] = n
    return nodes

def refs(n):
    return set(n.get("dependencies", []) + n.get("dependsOnIds", []) + n.get("sourceIds", []) + ([n["parentId"]] if n.get("parentId") else []))

def validate(nodes, root):
    errors = []
    for k,n in nodes.items():
        if not ID.fullmatch(k): errors.append("invalid ID: " + k)
        for d in refs(n):
            if d not in nodes: errors.append(k + " missing reference " + d)
        for a in n.get("artifacts", []):
            p = (root / a["path"]).resolve()
            if not p.is_relative_to(root.resolve()): errors.append(k + " unsafe path")
            elif a["status"] != "planned" and not p.is_file(): errors.append(k + " missing artifact " + a["path"])
        if n["status"] in DONE and (not n.get("evidenceCommit") or any(v not in {"verified","approved","not_applicable"} for v in n.get("checks", {}).values()) or not n.get("artifacts")):
            errors.append(k + " incomplete evidence")
    visiting, visited = set(), set()
    def visit(k):
        if k in visiting:
            errors.append("cycle: " + k); return
        if k in visited: return
        visiting.add(k)
        for d in refs(nodes[k]):
            if d in nodes: visit(d)
        visiting.remove(k); visited.add(k)
    for k in nodes: visit(k)
    return errors

def ready(nodes):
    return [k for k,n in sorted(nodes.items()) if n["status"] in {"planned","in_progress"} and all(d in nodes and nodes[d]["status"] in DONE for d in refs(n))]

def impact(nodes, key):
    if key not in nodes: raise ValueError("unknown ID: " + key)
    seen = {key}
    while True:
        new = seen | {k for k,n in nodes.items() if refs(n) & seen}
        if new == seen: return sorted(seen - {key})
        seen = new

def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["validate","next","impact","status","resume"])
    p.add_argument("id", nargs="?")
    p.add_argument("--root", type=Path, default=ROOT)
    a = p.parse_args()
    nodes = load(a.root)
    errors = validate(nodes,a.root)
    if errors:
        print(json.dumps({"errors":errors},ensure_ascii=False)); return 1
    if a.command == "validate": result = {"valid":True,"units":len(nodes)}
    elif a.command == "next": result = {"ready":ready(nodes)}
    elif a.command == "impact": result = {"affected":impact(nodes,a.id)}
    elif a.command == "status": result = {s:sum(n["status"]==s for n in nodes.values()) for s in sorted({n["status"] for n in nodes.values()})}
    else:
        cursor = json.loads((a.root/"control/design-cursor.json").read_text(encoding="utf-8"))
        key = cursor["activeUnitId"]
        if key not in nodes: raise ValueError("invalid cursor")
        result = {"cursor":cursor,"unit":nodes[key],"ready":ready(nodes)}
    print(json.dumps(result,ensure_ascii=False,indent=2)); return 0

if __name__ == "__main__":
    raise SystemExit(main())
