// Read-only deterministic import plan. Never copies, deletes or approves source assets.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {validateMigrationImport} from '../src/core/migration-import-contract.mjs';
export function planMigrationDelta(sourceEntries,localEntries,contract,{referencedPaths=[]}={}){
 const referenced=new Set(referencedPaths);
 if(!Array.isArray(sourceEntries)||!Array.isArray(localEntries))throw Error('Expected migration entry arrays');
 const local=new Map();
 for(const entry of localEntries){const accepted=validateMigrationImport(entry,contract);if(local.has(accepted.localPath))throw Error('Duplicate local migration path');local.set(accepted.localPath,accepted);}
 const seen=new Set(),plan=[];
 for(const raw of sourceEntries){
  const entry=validateMigrationImport(raw,contract);
  if(seen.has(entry.localPath))throw Error('Duplicate source migration path');
  seen.add(entry.localPath);
  const existing=local.get(entry.localPath);
  const unchanged=existing&&existing.sourceCommitSha===entry.sourceCommitSha&&existing.sourceBlobSha===entry.sourceBlobSha&&existing.localSha256===entry.localSha256;
  plan.push({localPath:entry.localPath,action:unchanged?'skip':'review',reason:unchanged?'identical-pinned-source-and-content':'missing-or-changed-source',placementAllowed:false});
 }
 for(const [localPath] of local)if(!seen.has(localPath))plan.push({localPath,action:referenced.has(localPath)?'blocked-delete':'delete-candidate',reason:referenced.has(localPath)?'active-reference-protected':'not-in-source-requires-explicit-deletion-approval',placementAllowed:false});
 return plan.sort((a,b)=>a.localPath.localeCompare(b.localPath));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [sourcePath,localPath,contractPath]=process.argv.slice(2);
 if(!sourcePath||!localPath||!contractPath)throw Error('Usage: node scripts/import-dev2-delta.mjs <source-manifest> <local-manifest> <contract-json>');
 const [source,local,contract]=await Promise.all([sourcePath,localPath,contractPath].map(p=>readFile(p,'utf8').then(JSON.parse)));
 console.log(JSON.stringify(planMigrationDelta(source.entries,local.entries,contract.importContract??contract),null,2));
}
