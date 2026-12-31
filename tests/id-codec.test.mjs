import { encodeSegments, decodeSegments, assertUniqueIds } from '../design/id-codec.mjs';
import assert from 'node:assert/strict';
const examples = [
  [['MAP2D','SAVE-STAGE'],'MAP2D-SAVE--STAGE'],
  [['A--B'],'A----B'],
  [['A-B','C'],'A--B-C'],
  [['A','B-C'],'A-B--C'],
  [['EX','01','MAP2D'],'EX-01-MAP2D']
];
for (const [segments,encoded] of examples) {
  assert.equal(encodeSegments(segments),encoded);
  assert.deepEqual(decodeSegments(encoded),segments);
}
for (const bad of [['-A'],['A-'],[''],['A',''],['あ']]) {
  assert.throws(()=>encodeSegments(bad));
}
for (const bad of ['','-A','A-','A---B','A B','A-----B']) {
  assert.throws(()=>decodeSegments(bad));
}
assert.equal(assertUniqueIds(['A','B']),true);
assert.throws(()=>assertUniqueIds(['A','A']));
console.log('ID codec: 5 round trips, 5 invalid segment cases, 6 malformed IDs, 2 uniqueness cases passed');
