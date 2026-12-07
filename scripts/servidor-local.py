#!/usr/bin/env python3
"""Servidor local do painel para testes (modo de teste com dados falsos).
Igual ao `python3 -m http.server`, mas com fila de conexões maior: o padrão (5) faz o macOS
recusar parte dos arquivos js/ quando o navegador pede todos de uma vez.
uso: python3 scripts/servidor-local.py [porta]   (padrão 8765) → http://127.0.0.1:8765/index.html
"""
import os, sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # sempre a versão mais nova dos arquivos
        super().end_headers()
    def log_message(self, *a):
        pass

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
print(f'Painel em http://127.0.0.1:{port}/index.html (modo de teste)', flush=True)
Server(('127.0.0.1', port), partial(Handler, directory=root)).serve_forever()
