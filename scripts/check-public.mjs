import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ignored = new Set(['node_modules','.git','.gradle','build','dist','releases','test-results','playwright-report','verification','.test-data','__pycache__']);
const generated = /^(?:android\/(?:local\.properties|capacitor\.settings\.gradle|capacitor-cordova-android-plugins(?:\/|$))|android\/app\/(?:capacitor\.build\.gradle|src\/main\/res\/xml\/config\.xml|src\/main\/assets(?:\/|$)))/;
const forbiddenName = /(?:^|\/)(?:\.env(?:\..*)?|acceptance-input\.json|private-app-build\.json|device\.json|auth\.json|master\.key|vault\.enc)$|\.(?:p12|pfx|jks|keystore|dpapi|key|pem|apk|aab|log|pyc)$/i;
export async function sourceFiles() {
  const found=[];
  async function walk(rel='') {
    for (const entry of await fs.readdir(path.join(root,rel),{withFileTypes:true})) {
      const file=rel?`${rel}/${entry.name}`:entry.name;
      if (ignored.has(entry.name)||generated.test(file)) continue;
      if (entry.isSymbolicLink()) throw new Error(`Symlink is not a public source file: ${file}`);
      if (entry.isDirectory()) await walk(file); else found.push(file);
    }
  }
  await walk(); return found.sort();
}
const patterns = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ['provider token', /\b(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{24,})\b/],
  ['credentials in URL', /https?:\/\/[^\s/@:]+:[^\s/@]+@/],
  ['private activation build', /__PRIVATE_CONFIG__|OPENTEAM_PRIVATE_CONFIG|mobile-private\/v1|activationCode\s*[:=]/],
  ['personal filesystem path', /(?:[A-Z]:[\\/](?:Users|Documents and Settings)[\\/]|\/home\/(?!box(?:\/|\b)|runner(?:\/|\b))[^/\s]+\/)/],
];
export async function checkPublic(files) {
  files ??= await sourceFiles();
  const problems=[];
  for (const file of files) {
    if (file!=='.env.example'&&forbiddenName.test(file)) problems.push(`${file}: prohibited file type`);
    const data=await fs.readFile(path.join(root,file));
    if (data.includes(0)) continue; // Binary assets are checked separately against the private build inputs.
    const text=data.toString('utf8');
    for(const [label,pattern] of patterns) {
      if (file==='scripts/check-public.mjs') continue;
      const checked=label==='credentials in URL' && /(?:\.test\.(?:integrated\.)?(?:ts|mjs)$|Test\.java$)/.test(file)
        ? text.replaceAll(/https:\/\/(?:user:pass@example\.(?:org|test)|user:pw@example\.com|user:password@runtime\.example|owner:secret@openteam\.test)/g,'https://example.test')
        : text;
      if (pattern.test(checked)) problems.push(`${file}: ${label}`);
    }
  }
  // Ignoring a file does not remove a copy that was already committed.
  try {
    const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).split('\0').filter(Boolean);
    for(const file of tracked) if (!files.includes(file)) problems.push(`${file}: generated or excluded file is tracked`);
  } catch { /* A downloaded source archive may not contain .git. */ }
  if (problems.length) throw new Error(`Public-source check failed:\n${[...new Set(problems)].join('\n')}`);
  return files;
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const files=await checkPublic();
  console.log(`Public-source check passed (${files.length} files).`);
}
