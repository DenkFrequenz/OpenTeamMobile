"""Use a released HTTP API without putting credentials in model/tool arguments."""
import base64
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def configuration(entry_id, environ=os.environ):
    entries = json.loads(environ.get('SHARED_VAULT_INDEX', '[]'))
    entry = next((e for e in entries if e['id'] == entry_id and e['kind'] == 'api'), None)
    if not entry:
        raise ValueError('API ist nicht freigegeben oder wurde entfernt.')
    fields = {k: environ.get(v, '') for k, v in entry['variables'].items()}
    fields['service'] = entry.get('service', fields.get('service', ''))
    if fields.get('service') != 'custom':
        raise ValueError('Für diesen Dienst den eingebauten Client verwenden.')
    return fields


def prepare(fields, data):
    base = urllib.parse.urlsplit(fields['baseUrl'])
    path = data.get('path', '')
    if not isinstance(path, str) or re.search(r'[\r\n\x00\\]', path) or path.startswith('//') or urllib.parse.urlsplit(path).scheme:
        raise ValueError('Nur relative Anfragepfade sind erlaubt.')
    prefix = base.path.rstrip('/') + '/'
    url = urllib.parse.urlsplit(urllib.parse.urljoin(urllib.parse.urlunsplit(base._replace(path=prefix)), path.lstrip('/')))
    # Decoding prevents encoded traversal from escaping the configured API prefix.
    decoded = urllib.parse.unquote(url.path)
    if base.scheme not in ('http', 'https') or base.username or base.password or url.netloc != base.netloc or not decoded.startswith(prefix) or '..' in decoded.split('/') or url.fragment:
        raise ValueError('Anfrage verlässt die eingerichtete API-Adresse.')
    headers = json.loads(fields.get('headers') or '{}')
    headers = {k.lower(): v for k, v in headers.items()}
    query = dict(urllib.parse.parse_qsl(url.query, keep_blank_values=True))
    extra_query = data.get('query', {})
    if not isinstance(extra_query, dict):
        raise ValueError('Query muss ein Objekt sein.')
    query.update(extra_query)
    key, auth = fields.get('key', ''), fields.get('authType', 'bearer')
    if auth == 'bearer':
        headers['authorization'] = 'Bearer ' + key
    elif auth == 'basic':
        headers['authorization'] = 'Basic ' + base64.b64encode((fields['username'] + ':' + key).encode()).decode()
    elif auth == 'header':
        headers[fields['authName'].lower()] = key
    elif auth == 'query':
        query[fields['authName']] = key
    elif auth != 'none':
        raise ValueError('Unbekannte Authentifizierungsart.')
    method = str(data.get('method', 'GET')).upper()
    if method not in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'):
        raise ValueError('Ungültige HTTP-Methode.')
    body = None
    if 'body' in data:
        headers.setdefault('content-type', 'application/json')
        body = json.dumps(data['body'], ensure_ascii=False).encode()
        if len(body) > 1024 * 1024:
            raise ValueError('Anfrage zu groß.')
    target = urllib.parse.urlunsplit(url._replace(query=urllib.parse.urlencode(query, doseq=True)))
    return urllib.request.Request(target, data=body, headers=headers, method=method)


def execute(fields, data, opener=None):
    request = prepare(fields, data)
    opener = opener or urllib.request.build_opener(NoRedirect())
    try:
        response = opener.open(request, timeout=30)
    except urllib.error.HTTPError as error:
        response = error
    except Exception:
        return {'ok': False, 'error': 'API nicht erreichbar; Adresse, Netzwerk und TLS prüfen.'}
    with response:
        raw = response.read(1024 * 1024 + 1)
        truncated = len(raw) > 1024 * 1024
        text = raw[:1024 * 1024].decode('utf-8', errors='replace')
        # Also remove credentials if a misconfigured API echoes request headers.
        secrets = [fields.get('key', ''), fields.get('username', '')]
        secrets.extend(json.loads(fields.get('headers') or '{}').values())
        if fields.get('authType') == 'basic':
            secrets.append(base64.b64encode((fields['username'] + ':' + fields['key']).encode()).decode())
        for value in secrets:
            if value:
                for encoded in (value, urllib.parse.quote(value, safe=''), json.dumps(value)[1:-1]):
                    text = text.replace(encoded, '[VERTRAULICH]')
        return {'ok': 200 <= response.code < 300, 'status': response.code, 'body': text, 'truncated': truncated}


if __name__ == '__main__':
    try:
        data = json.loads(sys.stdin.read(1024 * 1024 + 1))
        result = execute(configuration(data['id']), data)
    except Exception:
        result = {'ok': False, 'error': 'Anfrage ungültig oder API nicht freigegeben. Konfiguration prüfen.'}
    print(json.dumps(result, ensure_ascii=False))
