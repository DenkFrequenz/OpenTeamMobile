"""Generate a released login's TOTP inside the agent process, without logging its secret."""
import base64
import hashlib
import hmac
import json
import os
import struct
import sys
import time


def current_code(entry_id, environ=None, now=None):
    environ = os.environ if environ is None else environ
    entry = next((e for e in json.loads(environ.get('SHARED_VAULT_INDEX', '[]'))
                  if e['id'] == entry_id and e['kind'] == 'login'), None)
    if not entry:
        raise ValueError('Zugang ist nicht freigegeben.')
    fields = {k: environ.get(v, '') for k, v in entry['variables'].items()}
    if fields.get('totpEnabled') != 'true':
        raise ValueError('Für diesen Zugang ist kein Authenticator eingerichtet.')
    secret = fields['totpSecret']
    key = base64.b32decode(secret + '=' * ((8 - len(secret) % 8) % 8))
    algorithm = fields.get('totpAlgorithm', 'SHA1').lower()
    digits, period = int(fields.get('totpDigits', '6')), int(fields.get('totpPeriod', '30'))
    if algorithm not in ('sha1', 'sha256', 'sha512') or digits not in (6, 8) or not 15 <= period <= 120:
        raise ValueError('Ungültige Authenticator-Einstellungen.')
    timestamp = time.time() if now is None else now
    step = int(timestamp // period)
    digest = hmac.new(key, struct.pack('>Q', step), getattr(hashlib, algorithm)).digest()
    offset = digest[-1] & 15
    number = (struct.unpack('>I', digest[offset:offset+4])[0] & 0x7fffffff) % (10 ** digits)
    return {'code': str(number).zfill(digits), 'expiresAt': (step + 1) * period * 1000,
            'serverTime': int(timestamp * 1000), 'period': period}


if __name__ == '__main__':
    try:
        data = json.loads(sys.stdin.read(4096))
        print(json.dumps(current_code(data['id'])))
    except Exception:
        print(json.dumps({'error': '2FA-Code nicht verfügbar. Freigabe und Einrichtung prüfen.'}))
        sys.exit(1)
