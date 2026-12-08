import { describe, it, expect } from 'vitest';
import { generateTotp, normalizeTotp } from '../server-extension/totp';
import { SharedVault } from '../server-extension/shared-vault';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base32=(s:string)=>{let bits=0,v=0,out='';for(const b of Buffer.from(s)){v=(v<<8)|b;bits+=8;while(bits>=5){bits-=5;out+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[(v>>>bits)&31];v&=(1<<bits)-1;}}if(bits)out+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[(v<<(5-bits))&31];return out;};
const sha1=base32('12345678901234567890');
const vectors=[
  [59,'94287082','46119246','90693936'],
  [1111111109,'07081804','68084774','25091201'],
  [1111111111,'14050471','67062674','99943326'],
  [1234567890,'89005924','91819424','93441116'],
  [2000000000,'69279037','90698825','38618901'],
  [20000000000,'65353130','77737706','47863826'],
] as const;
describe('RFC 6238 Authenticator',()=>{
  for(const [i,algorithm] of ['SHA1','SHA256','SHA512'].entries()) for(const row of vectors) it(`${algorithm} RFC vector at ${row[0]}`,()=>{
    const raw=['12345678901234567890','12345678901234567890123456789012','1234567890123456789012345678901234567890123456789012345678901234'][i];
    expect(generateTotp({totpEnabled:'true',totpSecret:base32(raw),totpAlgorithm:algorithm,totpDigits:'8'},row[0]*1000).code).toBe(row[i+1]);
  });
  it('imports URI settings, preserves leading zeros and reports an exact expiry',()=>{
    const n=normalizeTotp({totpEnabled:'true',totpSecret:`otpauth://totp/Example:user?secret=${sha1}&digits=8&algorithm=SHA1&period=30`});
    const result=generateTotp(n,1111111109000);expect(result.code).toBe('07081804');expect(result.expiresAt-result.serverTime).toBe(1000);
    expect(generateTotp({...n,totpDigits:'6'},59000).code).toBe('287082');
  });
  it('rejects unsupported, ambiguous and malformed setup instead of silently generating a wrong code',()=>{
    for(const secret of ['123456','otpauth://hotp/x?secret='+sha1,`otpauth://totp/x?secret=${sha1}&secret=${sha1}`,`otpauth://totp/x?secret=${sha1}&algorithm=MD5`,`otpauth://totp/x?secret=${sha1}&digits=7`,`otpauth://totp/x?secret=${sha1}&period=0`]) expect(()=>normalizeTotp({totpEnabled:'true',totpSecret:secret})).toThrow();
  });
  it('encrypts the seed, hides it from lists, enforces sharing and clears disabled 2FA',()=>{
    const dir=mkdtempSync(join(tmpdir(),'ot-totp-'));
    try {
      const vault=new SharedVault(dir),input={kind:'login',label:'2FA test',enabled:true,fields:{username:'tester',password:'synthetic-password',url:'https://example.com',totpEnabled:'true',totpSecret:sha1}};
      const entry=vault.save(input);
      expect(entry.totpEnabled).toBe(true);expect(JSON.stringify(vault.list())).not.toContain(sha1);
      expect(readFileSync(join(dir,'vault.enc'),'utf8')).not.toContain(sha1);
      expect(vault.environment().SHARED_VAULT_INDEX).not.toContain(sha1);
      expect(vault.totp(entry.id).code).toMatch(/^\d{6}$/);
      const updated=vault.save({...input,enabled:false,revision:entry.revision,fields:{...input.fields,totpSecret:''}},entry.id);
      expect(vault.environment()[entry.variables.totpSecret]).toBeUndefined();
      expect(vault.reveal(entry.id).fields.totpSecret).toBe(sha1);
      vault.save({...input,revision:updated.revision,fields:{...input.fields,totpEnabled:'false'}},entry.id);
      expect(vault.reveal(entry.id).fields.totpSecret).toBeUndefined();expect(()=>vault.totp(entry.id)).toThrow();
    } finally {rmSync(dir,{recursive:true,force:true});}
  });
});
