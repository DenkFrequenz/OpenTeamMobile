import io
import json
import os
import unittest
from unittest.mock import patch
import twocaptcha

class ClientTest(unittest.TestCase):
    def test_key_only_in_https_body(self):
        with patch.dict(os.environ, {'TWOCAPTCHA_API_KEY':'synthetic-test-secret'}):
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"errorId":0,"balance":3}')) as fetch:
                self.assertEqual(twocaptcha.call('getBalance',{}),{'balance':3})
                request=fetch.call_args.args[0]
                self.assertEqual(request.full_url,'https://api.2captcha.com/getBalance')
                self.assertEqual(json.loads(request.data)['clientKey'],'synthetic-test-secret')
    def test_provider_error_description_is_not_returned(self):
        with patch.dict(os.environ, {'TWOCAPTCHA_API_KEY':'synthetic-test-secret'}):
            with patch('urllib.request.urlopen',return_value=io.BytesIO(b'{"errorId":1,"errorCode":"ERROR_KEY_DOES_NOT_EXIST","errorDescription":"private input"}')):
                result=twocaptcha.call('getBalance',{})
                self.assertNotIn('private input',json.dumps(result))
                self.assertFalse(result['ok'])
    def test_missing_key_and_unknown_methods_fail_before_network(self):
        with patch.dict(os.environ,{},clear=True):
            with self.assertRaises(ValueError): twocaptcha.call('getBalance',{})
        with self.assertRaises(ValueError):twocaptcha.call('https://unrelated.example',{})
    def test_task_uses_stored_key_and_returns_task_identifier(self):
        with patch.dict(os.environ, {'TWOCAPTCHA_API_KEY':'synthetic-test-secret'}):
            with patch('urllib.request.urlopen',return_value=io.BytesIO(b'{"errorId":0,"taskId":1234,"clientKey":"hidden"}')) as fetch:
                result=twocaptcha.call('createTask',{'clientKey':'untrusted','task':{'type':'TextCaptchaTask','comment':'test'}})
                self.assertEqual(result,{'taskId':1234})
                self.assertEqual(json.loads(fetch.call_args.args[0].data)['clientKey'],'synthetic-test-secret')

if __name__=='__main__':unittest.main()
