"""
电台后端 API — 使用 netease-cloud-music-dl 的 CloudApi

提供网易云歌单搜索/歌曲URL获取，替代 Node.js NeteaseCloudMusicApi

用法：
    uv run python scripts/api_server.py [--port 3001]
"""
import json
import sys
import os
import ssl
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, quote as url_encode

# Fix SSL cert path for requests on Windows
# certifi.where() 返回的路径可能不存在（Windows 开发环境常见问题）
# 改用 Anaconda 自带的 CA bundle
_CERT_PATH = r'D:\anaconda3\Library\ssl\cacert.pem'
if not os.path.exists(_CERT_PATH):
    # fallback: try to find any cacert.pem
    import certifi
    _CERT_PATH = certifi.where()
os.environ['SSL_CERT_FILE'] = _CERT_PATH
os.environ['REQUESTS_CA_BUNDLE'] = _CERT_PATH
import requests as _requests
_requests.adapters.DEFAULT_RETRIES = 3
# Monkey-patch the default cert path used by urllib3
try:
    import urllib3
    urllib3.util.ssl_.DEFAULT_CERTS = _CERT_PATH
except:
    pass

# 添加 ncm 模块路径
sys.path.insert(0, r'D:\Claw\scripts\netease-cloud-music-dl')
from ncm.api import CloudApi
from ncm.constants import headers

api = CloudApi()

PORT = int(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--port' else 3001)


class Handler(BaseHTTPRequestHandler):

    def _json(self, data, code=200):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def do_OPTIONS(self):
        self._json({})

    def _get_params(self):
        parsed = urlparse(self.path)
        return parse_qs(parsed.query), parsed.path.rstrip('/')

    def do_GET(self):
        params, path = self._get_params()

        if path == '/search':
            keywords = params.get('keywords', [''])[0]
            limit = int(params.get('limit', [20])[0])
            try:
                # Use weapi search (encrypted POST)
                url = 'http://music.163.com/weapi/search/get'
                body = {'s': keywords, 'type': 1000, 'limit': limit, 'offset': 0}
                data = api.post_request(url, body)
                if data is None:
                    self._json({'error': 'search returned no result', 'code': 500}, 500)
                else:
                    self._json(data)
            except Exception as e:
                self._json({'error': str(e)}, 500)

        elif path == '/playlist/detail':
            pid = params.get('id', [''])[0]
            if not pid:
                self._json({'error': 'missing id'}, 400)
                return
            try:
                from ncm.constants import get_playlist_url
                url = get_playlist_url(pid)
                data = api.get_request(url)
                self._json(data)
            except Exception as e:
                self._json({'error': str(e)}, 500)

        elif path == '/song/url':
            ids = params.get('id', [''])[0]
            if not ids:
                self._json({'error': 'missing id'}, 400)
                return
            try:
                song_ids = [s.strip() for s in ids.split(',') if s.strip()]
                # Batch all IDs in one weapi request instead of N individual calls
                url = 'http://music.163.com/weapi/song/enhance/player/url?csrf_token='
                body = {'ids': [int(s) for s in song_ids], 'br': 320000, 'csrf_token': ''}
                data = api.post_request(url, body)
                if data and data.get('data'):
                    self._json({'data': data['data']})
                else:
                    self._json({'data': [{'id': int(s), 'url': None, 'br': 0}
                                          for s in song_ids]})
            except Exception as e:
                self._json({'error': str(e)}, 500)

        elif path == '/song/detail':
            ids = params.get('ids', [''])[0]
            if not ids:
                self._json({'error': 'missing ids'}, 400)
                return
            try:
                # Use weapi v3/song/detail (encrypted POST) — the old GET endpoint is deprecated
                url = 'http://music.163.com/weapi/v3/song/detail'
                all_ids = [s.strip() for s in ids.split(',') if s.strip()]
                # Build c param like: [{"id":123},{"id":456}]
                song_list = json.dumps([{'id': int(sid)} for sid in all_ids])
                body = {'c': song_list, 'csrf_token': ''}
                data = api.post_request(url, body)
                if data is None:
                    self._json({'songs': [], 'code': 200})
                else:
                    self._json({'songs': data.get('songs', []), 'code': 200})
            except Exception as e:
                self._json({'error': str(e)}, 500)

        elif path == '/health' or path == '/':
            self._json({'status': 'ok', 'source': 'ncm'})

        else:
            self._json({'error': 'not found'}, 404)

    do_POST = do_GET

    def log_message(self, format, *args):
        print(f'  {args[0]} {args[1]} {args[2]}')


def main():
    server = HTTPServer(('0.0.0.0', PORT), Handler)
    print(f'🎵 电台API服务 (ncm) → http://localhost:{PORT}')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n👋 已停止')


if __name__ == '__main__':
    main()
