"""A real, deterministic stdio MCP service for the dedicated acceptance deployment."""
import json
import sys
from pathlib import Path
from decimal import Decimal

for line in sys.stdin:
    message = json.loads(line)
    if 'id' not in message:
        continue
    method = message.get('method')
    params = message.get('params', {})
    if method == 'initialize':
        result = {
            'protocolVersion': params.get('protocolVersion', '2025-03-26'),
            'capabilities': {'tools': {}},
            'serverInfo': {'name': 'openteam-acceptance-calculator', 'version': '1.0.0'},
        }
    elif method == 'ping':
        result = {}
    elif method == 'tools/list':
        result = {'tools': [{
            'name': 'multiply',
            'description': 'Multiply two exact decimal numbers for the Android acceptance check.',
            'inputSchema': {'type': 'object', 'properties': {
                'a': {'type': 'number'}, 'b': {'type': 'number'},
            }, 'required': ['a', 'b'], 'additionalProperties': False},
            'annotations': {'readOnlyHint': True, 'destructiveHint': False, 'openWorldHint': False},
        }]}
    elif method == 'tools/call' and params.get('name') == 'multiply':
        args = params['arguments']
        value = Decimal(str(args['a'])) * Decimal(str(args['b']))
        result = {'content': [{'type': 'text', 'text': f'Android-MCP-Prüfung: {value}'}]}
        with Path('/workspace/android-mcp-calls.jsonl').open('a') as audit:
            audit.write(json.dumps({'a': str(args['a']), 'b': str(args['b']), 'result': str(value)}) + '\n')
        print('acceptance multiply executed', file=sys.stderr, flush=True)
    else:
        print(json.dumps({'jsonrpc': '2.0', 'id': message['id'], 'error': {
            'code': -32601, 'message': 'Method not found',
        }}), flush=True)
        continue
    print(json.dumps({'jsonrpc': '2.0', 'id': message['id'], 'result': result}), flush=True)
