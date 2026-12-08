import { describe,it,expect,vi,afterEach } from 'vitest';
import { apiHeaders, apiTarget, buildApiRequest, checkApi, normalizeApiFields } from '../server-extension/api-service';
const config={service:'custom',baseUrl:'https://example.test/api/v1',key:'test-secret',authType:'bearer'};
afterEach(()=>vi.unstubAllGlobals());
describe('Configured HTTP APIs',()=>{
  it('keeps endpoint paths and injects each supported authentication mode',()=>{
    expect(buildApiRequest(config,'items').url.href).toBe('https://example.test/api/v1/items');
    expect(buildApiRequest(config).headers.authorization).toBe('Bearer test-secret');
    expect(buildApiRequest({...config,authType:'header',authName:'x-token'}).headers['x-token']).toBe('test-secret');
    expect(buildApiRequest({...config,authType:'query',authName:'key'},'items?q=x').url.searchParams.get('key')).toBe('test-secret');
    expect(buildApiRequest({...config,authType:'basic',username:'owner'}).headers.authorization).toBe('Basic '+Buffer.from('owner:test-secret').toString('base64'));
    expect(normalizeApiFields({...config,authType:'none'}).key).toBe('');
  });
  it('rejects key leakage through endpoint escapes and conflicting headers',()=>{
    for(const path of ['https://evil.test','//evil.test','../other','%2e%2e/other','\\evil.test'])expect(()=>apiTarget(config.baseUrl,path)).toThrow();
    expect(()=>apiTarget('https://user:pass@example.test')).toThrow();
    expect(()=>apiHeaders('[{"name":"x-token","value":"one"},{"name":"X-Token","value":"two"}]')).toThrow();
    expect(()=>normalizeApiFields({...config,headers:'{"Authorization":"other"}'})).toThrow();
    expect(()=>apiHeaders('{"host":"other"}')).toThrow();
  });
  it('does not follow redirects or expose response bodies in checks',async()=>{
    const fetch=vi.fn(async()=>new Response('test-secret',{status:302,headers:{location:'https://evil.test'}}));vi.stubGlobal('fetch',fetch);
    const result=await checkApi(config);expect(result.ok).toBe(false);expect(fetch.mock.calls[0][1].redirect).toBe('manual');expect(JSON.stringify(result)).not.toContain('test-secret');
  });
});
