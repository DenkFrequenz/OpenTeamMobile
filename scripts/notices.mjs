import fs from 'node:fs/promises';
import path from 'node:path';
const packages=new Map();
async function scan(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])){
    if(!entry.isDirectory()||entry.name.startsWith('.'))continue;
    const root=path.join(dir,entry.name);
    if(entry.name.startsWith('@')){await scan(root);continue;}
    try {const p=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));packages.set(`${p.name}@${p.version}`,{root,...p});}catch{}
    await scan(path.join(root,'node_modules'));
  }
}
await scan('node_modules');await fs.mkdir('licenses',{recursive:true});
const rows=[],generated=new Set();
for(const [id,p] of [...packages].sort()){
  const notices=[];
  for(const file of await fs.readdir(p.root))if(/^(licen[sc]e|copying|notice)([.\-_]|$)/i.test(file)){
    const source=path.join(p.root,file);if(!(await fs.stat(source)).isFile())continue;
    const name=`${id.replace(/[^\w.-]/g,'_')}-${file}`;generated.add(name);await fs.copyFile(source,path.join('licenses',name));notices.push(`[${file}](licenses/${name})`);
  }
  rows.push(`| ${id} | ${typeof p.license==='string'?p.license:'Siehe Paket'} | ${notices.join(', ')||'Lizenzangabe aus Paketmetadaten'} |`);
}
await fs.writeFile('THIRD_PARTY_NOTICES.md',`# Hinweise zu Fremdsoftware\n\nOpenTeam: GPL-3.0, Copyright der jeweiligen Mitwirkenden. Referenz v0.0.20, Commit 3c7cb2297e6175a49c2aa725030422b1d316f7d9. Originaltexte unter vendor/LICENSE. Übernommen sind der HTTP-Client, Verträge und Darstellungslogik; die Android-Oberfläche und die Java-Brücke sind eigene Ergänzungen.\n\nnoVNC 1.6.0: MPL-2.0 mit zusätzlichen Teil-Lizenzen; ESM-Quellcode mit begrenzter, fehlertoleranter Videodecoder-Prüfung unter vendor/novnc, Lizenztexte unter vendor/novnc/docs. Die Build-Auflösung verwendet diesen Quellcode anstelle der fehlerhaften kompilierten npm-Fassung.\n\nDie folgende Liste umfasst Laufzeit- und Entwicklungsabhängigkeiten. Nicht jede Entwicklungsabhängigkeit wird in die APK eingebunden. AndroidX steht unter Apache-2.0; Lizenz: https://www.apache.org/licenses/LICENSE-2.0 . AndroidX-Quellen: https://android.googlesource.com/platform/frameworks/support/ .\n\n| Paket | Lizenz | Mitgelieferte Hinweise |\n|---|---|---|\n${rows.join('\n')}\n`);
console.log(`License notices collected for ${packages.size} packages.`);
for(const name of await fs.readdir('licenses'))if(!generated.has(name))await fs.unlink(path.join('licenses',name));
const texts=[await fs.readFile('LICENSE','utf8'),await fs.readFile('THIRD_PARTY_NOTICES.md','utf8')];
for(const name of (await fs.readdir('licenses')).sort())texts.push(`\n\n===== ${name} =====\n\n${await fs.readFile(path.join('licenses',name),'utf8')}`);
for(const name of await fs.readdir('vendor/novnc/docs'))if(/^LICENSE/i.test(name))texts.push(`\n\n===== noVNC ${name} =====\n\n${await fs.readFile(path.join('vendor/novnc/docs',name),'utf8')}`);
texts.push('\n\n===== Manrope font (SIL Open Font License 1.1) =====\n\n'+await fs.readFile('public/fonts/OFL.txt','utf8'));
await fs.writeFile('public/licenses.txt',texts.join('\n'));
