import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const page=new URL("../prototype/data-driven/viewer.html",import.meta.url);
test("browser launch page imports real saved-stage viewer and Three GLTF loader",async()=>{
 const html=await readFile(page,"utf8");
 assert.match(html,/browser-stage-viewer-page\.mjs/);
 assert.match(html,/GLTFLoader/);
 assert.match(html,/mountStageViewer\(/);
 assert.match(html,/stageUrl,mastersUrl,registryUrl/);
 assert.match(html,/role="status"/);
});
test("browser launch page requires published stage, masters and registry URLs",async()=>{
 const html=await readFile(page,"utf8");
 assert.match(html,/!stageUrl\|\|!mastersUrl\|\|!registryUrl/);
 assert.match(html,/デモデータは自動生成しません/);
 assert.doesNotMatch(html,/demo-data\.json/);
});
