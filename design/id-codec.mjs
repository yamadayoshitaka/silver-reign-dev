// Proposed ID codec for NEW semantic segments. Existing IDs remain opaque.
export function encodeSegments(parts) {
  if (!Array.isArray(parts) || parts.length === 0) throw Error('segments required');
  return parts.map(part => {
    if (typeof part !== 'string' || !/^[A-Z0-9_](?:[A-Z0-9_-]*[A-Z0-9_])?$/.test(part)) throw Error('invalid segment');
    return part.replaceAll('-', '--');
  }).join('-');
}
export function decodeSegments(id) {
  if (typeof id !== 'string' || !id || /[^A-Z0-9_-]/.test(id)) throw Error('invalid encoded ID');
  const parts = []; let current = '';
  for (let i = 0; i < id.length; i++) {
    if (id[i] !== '-') { current += id[i]; continue; }
    if (id[i+1] === '-') { current += '-'; i++; continue; }
    if (!current || current.endsWith('-')) throw Error('invalid boundary');
    parts.push(current); current = '';
  }
  if (!current || current.endsWith('-')) throw Error('invalid trailing segment');
  parts.push(current);
  if (encodeSegments(parts) !== id) throw Error('noncanonical encoded ID');
  return parts;
}
export function assertUniqueIds(ids) {
  const seen = new Set();
  for (const id of ids) { if (seen.has(id)) throw Error('duplicate ID: '+id); seen.add(id); }
  return true;
}
