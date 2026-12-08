import io,json,unittest,urllib.request
from shared_api import configuration,prepare,execute

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.fields={'service':'custom','baseUrl':'https://example.test/api','key':'secret-value','authType':'bearer','headers':'{}'}
    def test_only_released_entries(self):
        env={'SHARED_VAULT_INDEX':json.dumps([{'id':'one','kind':'api','service':'custom','variables':{'key':'KEY'}}]),'KEY':'secret-value'}
        self.assertEqual(configuration('one',env)['key'],'secret-value')
        self.assertEqual(configuration('one',env)['service'],'custom')
        with self.assertRaises(ValueError):configuration('two',env)
    def test_target_and_authentication(self):
        r=prepare(self.fields,{'path':'items','query':{'q':'ok'}})
        self.assertEqual(r.full_url,'https://example.test/api/items?q=ok')
        self.assertEqual(r.get_header('Authorization'),'Bearer secret-value')
        for path in ['../bad','https://bad.test','//bad.test','%2e%2e/bad','\\bad']:
            with self.assertRaises(ValueError):prepare(self.fields,{'path':path})
    def test_response_redaction(self):
        class Reply(io.BytesIO):code=200
        class Opener:
            def open(self,*args,**kwargs):return Reply(b'{"echo":"secret-value"}')
        result=execute(self.fields,{},Opener())
        self.assertTrue(result['ok']);self.assertNotIn('secret-value',result['body'])
    def test_body_and_query_auth(self):
        f={**self.fields,'authType':'query','authName':'key'}
        r=prepare(f,{'method':'POST','path':'things','query':{'key':'override'},'body':{'name':'ok'}})
        self.assertIn('key=secret-value',r.full_url)
        self.assertEqual(json.loads(r.data),{'name':'ok'})

if __name__=='__main__':unittest.main()
