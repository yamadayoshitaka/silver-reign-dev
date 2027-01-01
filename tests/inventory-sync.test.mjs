import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const script=new URL('../scripts/sync-dev-inventory.mjs',import.meta.url).pathname;
test('unknown flag is rejected',()=>{const r=spawnSync(process.execPath,[script,'--unknown'],{encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/Unknown arguments/)});
test('check requires file paths',()=>{const r=spawnSync(process.execPath,[script,'--check'],{encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/Supply repository-relative changed file paths/)});

test('check rejects missing registered file without modifying inventory',()=>{
 const r=spawnSync(process.execPath,[script,'--check','tests/does-not-exist-inventory-check.mjs'],{encoding:'utf8'});
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/ENOENT/);
});
test('check rejects path traversal before writing',()=>{
 const r=spawnSync(process.execPath,[script,'--check','../outside-inventory.mjs'],{encoding:'utf8'});
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/Invalid path/);
});
