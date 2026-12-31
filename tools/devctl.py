"""Development graph CLI; Python 3.10+, no dependencies."""
import argparse, json, re, hashlib, subprocess, os, tempfile, socket, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"(?:[A-Z0-9]|%2D|%25)+(?:-(?:[A-Z0-9]|%2D|%25)+)+")
DONE = {"verified", "approved"}

def encode_segment(value):
    if not isinstance(value,str) or not re.fullmatch(r"[A-Z0-9%-]+",value):
        raise ValueError("invalid segment")
    return value.replace("%","%25").replace("-","%2D")

def decode_id(value):
    if not ID.fullmatch(value): raise ValueError("invalid ID")
    return [re.sub(r"%2D|%25",lambda m: "-" if m.group()=="%2D" else "%",s) for s in value.split("-")]

def make_id(*segments):
    if len(segments)<2: raise ValueError("at least two segments required")
    return "-".join(encode_segment(s) for s in segments)

def load(root):
    nodes = {}
    for path in sorted((root / "control/design-units").glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("schemaVersion") != 1 or data.get("sectionId") != path.stem:
            raise ValueError("invalid section file: "+str(path))
        for n in data["units"]:
            if n.get("sectionId") != path.stem or not n["id"].startswith(path.stem+"-"):
                raise ValueError("section mismatch: "+n["id"])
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
        if n.get("status") not in {"planned","in_progress","draft","verified","approved"}: errors.append(k+" invalid status")
        if n.get("parentId") and not k.startswith(n["parentId"]+"-"): errors.append(k+" parent hierarchy mismatch")
        for d in refs(n):
            if d not in nodes: errors.append(k + " missing reference " + d)
        for a in n.get("artifacts", []):
            p = (root / a["path"]).resolve()
            if not p.is_relative_to(root.resolve()): errors.append(k + " unsafe path")
            elif a["status"] != "planned" and not p.is_file(): errors.append(k + " missing artifact " + a["path"])
        if n["status"] in DONE and (not re.fullmatch(r"[0-9a-f]{40}",n.get("evidenceCommit") or "") or not n.get("checks") or any(a.get("status")!="verified" for a in n.get("artifacts",[])) or any(v not in {"verified","approved","not_applicable"} for v in n.get("checks", {}).values()) or not n.get("artifacts")):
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

def parallel_plan(nodes):
    """Conservative batches: undeclared write scope runs alone."""
    batches = []
    for key in ready(nodes):
        n = nodes[key]
        writes = n.get("writePaths", [])
        scope = set(writes) | {"control/design-units/"+n.get("sectionId",key)+".json"}
        if not writes:
            batches.append({"ids":[key],"paths":sorted(scope),"exclusive":True})
            continue
        def overlap(a,b):
            return a==b or a.startswith(b.rstrip("/")+"/") or b.startswith(a.rstrip("/")+"/")
        for batch in batches:
            if not batch["exclusive"] and not any(overlap(a,b) for a in scope for b in batch["paths"]):
                batch["ids"].append(key)
                batch["paths"]=sorted(set(batch["paths"])|scope)
                break
        else:
            batches.append({"ids":[key],"paths":sorted(scope),"exclusive":False})
    return batches

def impact(nodes, key):
    if key not in nodes: raise ValueError("unknown ID: " + key)
    seen = {key}
    while True:
        new = seen | {k for k,n in nodes.items() if refs(n) & seen}
        if new == seen: return sorted(seen - {key})
        seen = new

def snapshot(nodes, root):
    result = {}
    for k,n in sorted(nodes.items()):
        artifacts = {}
        for a in n.get("artifacts", []):
            p = root / a["path"]
            if p.is_file(): artifacts[a["path"]] = hashlib.sha256(p.read_bytes()).hexdigest()
        result[k] = {"status":n["status"],"checks":n.get("checks",{}),"artifacts":artifacts,"refs":sorted(refs(n))}
    return result

def regression(before, after):
    errors = []
    rank = {"planned":0,"in_progress":1,"draft":2,"verified":3,"approved":4}
    for k,n in before.items():
        if k not in after:
            errors.append(k+" removed"); continue
        m = after[k]
        if rank.get(m["status"],-1)<rank.get(n["status"],-1): errors.append(k+" status regressed")
        for check,value in n["checks"].items():
            if value in {"verified","approved"} and m["checks"].get(check) not in {"verified","approved"}: errors.append(k+" check regressed: "+check)
        for path,digest in n["artifacts"].items():
            if path not in m["artifacts"]: errors.append(k+" artifact removed: "+path)
            elif n["status"] in DONE and m["artifacts"][path]!=digest: errors.append(k+" verified artifact changed: "+path)
        if set(n["refs"])-set(m["refs"]): errors.append(k+" dependency removed")
    return errors

def update_unit(root, key, expected, patch):
    """Single-file atomic update; history lives in the same transaction."""
    lock = root / "control/.devctl.lock"
    fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            json.dump({"pid":os.getpid(),"host":socket.gethostname(),"created":datetime.datetime.now(datetime.timezone.utc).isoformat()},f)
            f.flush(); os.fsync(f.fileno())
        nodes = load(root)
        if key not in nodes: raise ValueError("unknown ID")
        old = nodes[key]
        if old.get("revision", 0) != expected: raise ValueError("revision conflict")
        allowed = {"status","checks","artifacts","dependencies","dependsOnIds","sourceIds","parentId","evidenceCommit","fields","operations","transitions","layout","validation","writePaths"}
        if set(patch)-allowed: raise ValueError("unsupported patch keys")
        new = {**old, **patch, "revision":expected+1}
        new["history"] = old.get("history",[]) + [{"revision":expected+1,"timestamp":datetime.datetime.now(datetime.timezone.utc).isoformat(),"changes":{k:{"before":old.get(k),"after":v} for k,v in patch.items()}}]
        nodes[key] = new
        errors = validate(nodes,root)
        if errors: raise ValueError("; ".join(errors))
        path = root / "control/design-units" / (old["sectionId"]+".json")
        data = json.loads(path.read_text(encoding="utf-8"))
        data["units"] = [new if n["id"]==key else n for n in data["units"]]
        tmp = None
        try:
            with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=path.parent,delete=False) as f:
                tmp = Path(f.name)
                json.dump(data,f,ensure_ascii=False,indent=2)
                f.flush(); os.fsync(f.fileno())
            os.replace(tmp,path)
        finally:
            if tmp and tmp.exists(): tmp.unlink()
        return {"id":key,"revision":new["revision"]}
    finally:
        lock.unlink()

def resume_state(nodes, cursor):
    key = cursor.get("activeUnitId")
    candidates = ready(nodes)
    if key not in candidates:
        key = candidates[0] if candidates else None
    unit = nodes.get(key)
    checks = unit.get("checks",{}) if unit else {}
    check = next((k for k,v in checks.items() if v=="pending"),None)
    return {"activeUnitId":key,"activeSectionId":unit.get("sectionId") if unit else None,"activeCheck":check,"unit":unit,"ready":candidates,"reviewPending":[k for k,n in sorted(nodes.items()) if n["status"]=="draft"]}

def recover_lock(root):
    lock = root / "control/.devctl.lock"
    if not lock.exists(): return {"recovered":False,"reason":"no lock"}
    # Never remove malformed, remote-host, or live locks automatically.
    raw = lock.read_bytes()
    owner = json.loads(raw)
    if owner["host"] != socket.gethostname(): raise ValueError("remote lock; manual review required")
    pid = owner["pid"]
    if not isinstance(pid,int) or pid<=0: raise ValueError("invalid lock owner")
    try: os.kill(pid,0)
    except ProcessLookupError: pass
    except PermissionError: raise ValueError("cannot verify lock owner")
    else: raise ValueError("lock owner still alive")
    if lock.read_bytes()!=raw: raise ValueError("lock changed")
    lock.unlink()
    return {"recovered":True,"owner":owner}

def handoff(root,nodes):
    checkpoint=json.loads((root/"control/checkpoint.json").read_text(encoding="utf-8"))
    cursor=json.loads((root/"control/design-cursor.json").read_text(encoding="utf-8"))
    result={"phase":checkpoint["phase"],"next":checkpoint.get("next"),"externalDesign":resume_state(nodes,cursor)}
    if checkpoint["phase"]=="management-foundation":
        result["management"]=json.loads((root/"control/management.json").read_text(encoding="utf-8"))
    return result

def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["validate","next","impact","status","resume","snapshot","regression","update","recover-lock","handoff"])
    p.add_argument("id", nargs="?")
    p.add_argument("--baseline", type=Path)
    p.add_argument("--patch", type=Path)
    p.add_argument("--revision", type=int)
    p.add_argument("--root", type=Path, default=ROOT)
    a = p.parse_args()
    if a.command == "recover-lock":
        print(json.dumps(recover_lock(a.root),ensure_ascii=False)); return 0
    if a.command == "update":
        if not a.id or a.patch is None or a.revision is None: p.error("update requires ID --patch --revision")
        print(json.dumps(update_unit(a.root,a.id,a.revision,json.loads(a.patch.read_text(encoding="utf-8"))),ensure_ascii=False)); return 0
    nodes = load(a.root)
    errors = validate(nodes,a.root)
    if errors:
        print(json.dumps({"errors":errors},ensure_ascii=False)); return 1
    if a.command == "validate": result = {"valid":True,"units":len(nodes)}
    elif a.command == "handoff": result = handoff(a.root,nodes)
    elif a.command == "snapshot": result = snapshot(nodes,a.root)
    elif a.command == "regression":
        if not a.baseline: p.error("--baseline required")
        result = {"regressions": regression(json.loads(a.baseline.read_text(encoding="utf-8")),snapshot(nodes,a.root))}
        print(json.dumps(result,ensure_ascii=False,indent=2)); return int(bool(result["regressions"]))
    elif a.command == "next": result = {"ready":ready(nodes),"parallelBatches":parallel_plan(nodes)}
    elif a.command == "impact": result = {"affected":impact(nodes,a.id)}
    elif a.command == "status": result = {s:sum(n["status"]==s for n in nodes.values()) for s in sorted({n["status"] for n in nodes.values()})}
    else:
        cursor = json.loads((a.root/"control/design-cursor.json").read_text(encoding="utf-8"))
        result = resume_state(nodes,cursor)
    print(json.dumps(result,ensure_ascii=False,indent=2)); return 0

if __name__ == "__main__":
    raise SystemExit(main())
