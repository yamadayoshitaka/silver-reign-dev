// Candidate-only DEV2 migration manifest: never grants runtime or placement approval.
export function validateMigrationImport(entry,contract){
 if(!entry||!contract||!Array.isArray(contract.allowedPrefixes)||!contract.formats)throw Error('Invalid migration import contract');
 for(const key of contract.requiredFields??[])if(typeof entry[key]!=='string'||!entry[key].trim())throw Error('Missing migration field: '+key);
 const {sourcePath,localPath,sourceCommitSha,sourceBlobSha,localSha256,format}=entry;
 if(!/^[a-f0-9]{40}$/.test(sourceCommitSha)||!/^[a-f0-9]{40}$/.test(sourceBlobSha)||!/^[a-f0-9]{64}$/.test(localSha256))throw Error('Invalid migration hashes');
 if(!contract.formats[format])throw Error('Unknown migration format');
 const safe=p=>typeof p==='string'&&!p.startsWith('/')&&!p.includes('\\')&&!p.split('/').some(s=>!s||s==='.'||s==='..');
 if(!safe(sourcePath)||!safe(localPath)||!contract.allowedPrefixes.some(p=>localPath.startsWith(p)))throw Error('Migration path not permitted');
 const rule=contract.formats[format],extensions=rule.extensions??[rule.extension];
 if(!extensions.some(ext=>localPath.endsWith(ext)))throw Error('Migration extension mismatch');
 return Object.freeze({...entry,classification:'quality-pending',placementAllowed:false});
}
