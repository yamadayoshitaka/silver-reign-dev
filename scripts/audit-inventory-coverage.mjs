// DD-01: report the actual Git-tracked implementation and test coverage of the internal inventory.
// Audit is intentionally non-mutating; missing entries are explicit, not silently accepted.
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
const inventory=JSON.parse(await readFile(new URL("../design/internal/asset-inventory.json",import.meta.url),"utf8"));
const paths=new Set(inventory.records.map(r=>r.path));
const tracked=execFileSync("git",["ls-files","-z"],{cwd:new URL("..",import.meta.url),encoding:"utf8"}).split("\0").filter(Boolean);
const scope=tracked.filter(p=>/^(src\/|tests\/|schemas\/|scripts\/|prototype\/data-driven\/|\.github\/workflows\/)/.test(p));
const missing=scope.filter(p=>!paths.has(p));
const report={trackedScope:scope.length,registered:scope.length-missing.length,missing};
console.log("DD-01 AUDIT",JSON.stringify(report,null,2));
if(missing.length){console.error("DD-01 INCOMPLETE: unregistered tracked files",missing.length);process.exitCode=1;}
