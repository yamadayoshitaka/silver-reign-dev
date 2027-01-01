// Conservative test-selection report; never skip mandatory validation gates.
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {selectImpactedTests} from '../src/core/inventory-integrity.mjs';
const root=resolve(import.meta.dirname,'..');
const inventory=JSON.parse(await readFile(resolve(root,'design/internal/asset-inventory.json'),'utf8'));
const base=process.argv[2];
if(!base||!/^[a-f0-9]{40}$/.test(base))throw Error('Provide exact 40-character base commit SHA');
const changed=execFileSync('git',['diff','--name-only',base,'HEAD'],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(Boolean);
const tests=inventory.records.filter(r=>r.path.startsWith('tests/')&&r.path.endsWith('.test.mjs')&&r.exists).map(r=>r.path);
const selected=selectImpactedTests(inventory,changed,tests);
console.log(JSON.stringify({changed,mode:selected.mode,reason:selected.reason,selectedTests:selected.tests,totalRegisteredTests:tests.length,mandatoryFullSuite:true},null,2));
if(process.env.IMPACT_TEST_OUTPUT){
 if(!selected.tests.length)throw Error('No tests selected; refusing to skip validation');
 await writeFile(process.env.IMPACT_TEST_OUTPUT,selected.tests.join('\n')+'\n');
}
