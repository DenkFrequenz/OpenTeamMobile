"""2Captcha v2 client. Key stays in the process environment, never command arguments."""
import json
import os
import sys
import urllib.request

def call(method, payload):
    if method not in ('getBalance', 'createTask', 'getTaskResult'):
        raise ValueError('Erlaubt: getBalance, createTask, getTaskResult')
    key = os.environ.get('TWOCAPTCHA_API_KEY')
    if not key:
        raise ValueError('2Captcha im gemeinsamen Tresor hinterlegen und freigeben.')
    body = dict(payload)
    body['clientKey'] = key
    request = urllib.request.Request('https://api.2captcha.com/' + method,
        data=json.dumps(body).encode(), headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request, timeout=30) as response:
        result = json.load(response)
    # Never echo provider error descriptions or an outgoing request containing a secret.
    if result.get('errorId'):
        return {'ok':False, 'errorCode':str(result.get('errorCode','ERROR'))[:80]}
    return {k:v for k,v in result.items() if k in ('balance','taskId','status','solution','cost')}

if __name__ == '__main__':
    try:
        method=sys.argv[1] if len(sys.argv)>1 else 'getBalance'
        payload=json.load(sys.stdin) if not sys.stdin.isatty() else {}
        print(json.dumps(call(method,payload),ensure_ascii=False))
    except Exception:
        print(json.dumps({'ok':False,'error':'2Captcha-Anfrage fehlgeschlagen. Schlüssel, Dienst und Eingabe prüfen.'}))
        sys.exit(1)
