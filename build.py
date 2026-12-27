"""Build the static site and offline package in dist/."""
import base64
import gzip
import hashlib
from io import BytesIO
import json
from pathlib import Path
import os
import tempfile
import subprocess
import sys
import tarfile
from urllib.request import urlopen
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src' if (ROOT / 'src').is_dir() else ROOT
OUT = ROOT / 'dist'
CACHE = Path(os.environ.get('OCR_BUILD_CACHE', ROOT / '.cache'))


def check(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Dependency checksum mismatch, expected ' + expected)
    return data


def dependency(name, digest, url=None):
    path = CACHE / name
    if not path.exists():
        if url:
            with urlopen(url, timeout=120) as stream:
                payload = stream.read()
        else:
            subprocess.run([sys.executable, '-m', 'pip', 'download', '--no-deps',
                            'rapidocr-onnxruntime==1.4.4', '-d', str(CACHE)], check=True)
            payload = path.read_bytes()
        path.write_bytes(check(payload, digest))
    check(path.read_bytes(), digest)
    return path


def assets():
    data = {'worker.js': (SRC / 'worker.js').read_bytes()}
    runtime = dependency('ort.tgz', '0a38facf0672dfaaeaf352e8a9f44533732b60b4af93b9dd507fe7c2d2be437b',
                         'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.20.1.tgz')
    with tarfile.open(runtime) as package:
        for target, name in [('ort.wasm.min.js', 'ort.wasm.min.js'),
                             ('ort.wasm', 'ort-wasm-simd-threaded.wasm'),
                             ('ort.mjs', 'ort-wasm-simd-threaded.mjs')]:
            data[target] = package.extractfile('package/dist/' + name).read()
    model = dependency('rapidocr_onnxruntime-1.4.4-py3-none-any.whl',
                       '971d7d5f223a7a808662229df1ef69893809d8457d834e6373d3854bc1782cbf')
    with ZipFile(model) as package:
        for task in ('det', 'rec'):
            data[task + '.onnx'] = package.read(f'rapidocr_onnxruntime/models/ch_PP-OCRv4_{task}_infer.onnx')
    # The pinned rec model ends with an embedded UTF-8 dictionary in its metadata.
    data['keys.txt'] = check(data['rec.onnx'][-26249:],
                             '28b2362ad4ab2dc38769aa72feb535e3a9ddb3fd2a7585a05920e6393b1dc7f7')
    notices = dependency('onnx-notices', 'cf7342f7ba482ef715ae58f5f497a8d3564fa255164175aea324cd293c5701a0',
                         'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.20.1/ThirdPartyNotices.txt')
    data['licenses.txt'] = b'\n'.join([
        (ROOT / 'LICENSE').read_bytes(), (ROOT / 'TRADEMARKS.md').read_bytes(),
        (SRC / 'licenses.txt').read_bytes(), notices.read_bytes(),
    ])
    return data


def distribute(folder, name, files):
    # Only the explicit allowlist is eligible for packaging, never the parent repository.
    dest = OUT / folder
    # Build in a fresh tree. Never publish leftovers from an older build.
    with tempfile.TemporaryDirectory(dir=OUT) as scratch:
        stage = Path(scratch) / folder
        with ZipFile(Path(scratch) / name, 'w') as archive:
            for key, payload in files.items():
                path = stage / key
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(payload)
                archive.writestr(ZipInfo(key), payload, compress_type=ZIP_DEFLATED)
        if dest.exists():
            dest.rename(Path(scratch) / 'previous')
        stage.rename(dest)
        (Path(scratch) / name).replace(OUT / name)
    print(OUT / name)


def compact_weights(payload):
    """Round large floating weights to binary16 precision, keep ONNX ops in float32."""
    import numpy as np
    import onnx
    graph = onnx.load_from_string(payload)
    for node in graph.graph.node:
        if node.op_type != 'Constant':
            continue
        for attr in node.attribute:
            if not attr.HasField('t') or attr.t.data_type != onnx.TensorProto.FLOAT:
                continue
            if len(attr.t.raw_data) < 1024:
                continue
            weights = np.frombuffer(attr.t.raw_data, '<f4').astype('<f2').astype('<f4')
            if not np.isfinite(weights).all():
                raise ValueError("Non-finite weights")
            attr.t.raw_data = weights.tobytes()
    onnx.checker.check_model(graph)
    raw = graph.SerializeToString()
    # Group equal significance bytes so gzip can compress the zero-filled bits.
    return b''.join(raw[i::4] for i in range(4))


def pack(data):
    manifest = {}
    for name in ('ort.wasm.min.js', 'worker.js', 'ort.mjs', 'keys.txt',
                 'ort.wasm', 'det.onnx', 'rec.onnx'):
        raw = data.pop(name)
        if name.endswith('.onnx'):
            raw = compact_weights(raw)
        manifest[name] = store_parts(data, gzip.compress(raw, compresslevel=6, mtime=0))
    return manifest


def pack_pdf(data):
    """Lazy, content-addressed PDF.js assets. No remote font or CMap requests."""
    archive = dependency('pdfjs-6.5.438.tgz', '7461aefcd27c4ef0dd76f9ca5760f09466eb6b3f934432670c12132e7b3d6faa',
                         'https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz')
    buffer = BytesIO()
    notices = [b'PDF.js 6.5.438 https://github.com/mozilla/pdf.js']
    with tarfile.open(archive) as package, ZipFile(buffer, 'w') as output:
        for item in package:
            name = item.name.removeprefix('package/')
            if name.startswith(('cmaps/LICENSE', 'standard_fonts/LICENSE', 'wasm/LICENSE', 'LICENSE')):
                notices.append(name.encode() + b'\n' + package.extractfile(item).read())
            elif (name in ('build/pdf.min.mjs', 'build/pdf.worker.min.mjs',
                           'wasm/jbig2.wasm', 'wasm/openjpeg.wasm', 'wasm/qcms_bg.wasm')
                  or name.startswith(('cmaps/', 'standard_fonts/')) and item.isfile()):
                output.writestr(ZipInfo(Path(name).name), package.extractfile(item).read(),
                                compress_type=ZIP_DEFLATED)
    data['licenses.txt'] += b'\n\n' + b'\n\n'.join(notices)
    return store_parts(data, buffer.getvalue())


def store_parts(data, payload):
    parts = []
    limit = 512 * 1024
    for start in range(0, len(payload), limit):
        chunk = payload[start:start + limit]
        digest = hashlib.sha256(chunk).hexdigest()
        data['parts/' + digest + '.bin'] = chunk
        parts.append([digest, len(chunk)])
    return parts


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    data = assets()
    archive = dependency('fflate.tgz', '61fd5061e2fc8e5e3e3129f7f2fec7bd78a313e1bf4becbf1cc1cc9998d141dc',
                         'https://registry.npmjs.org/fflate/-/fflate-0.8.2.tgz')
    with tarfile.open(archive) as package:
        zip_js = package.extractfile('package/umd/index.js').read().decode()
        data['licenses.txt'] += (b'\n\nfflate 0.8.2 https://github.com/101arrowz/fflate\n'
                                 + package.extractfile('package/LICENSE').read())
    manifest = pack(data)
    pdf_parts = pack_pdf(data)
    files = {name: (SRC / name).read_bytes() for name in ('app.css', 'engine.js', 'documents.js', 'app.js', 'regions.js', 'preview.js', 'index.html')}
    files['engine.js'] = b'const bundle=' + json.dumps(manifest).encode() + b';\n' + files['engine.js']
    files['documents.js'] = b'const pdfParts=' + json.dumps(pdf_parts).encode() + b';\n' + files['documents.js']
    # Embed the small UI files, so a stale script cannot use a newer engine manifest.
    html = files['index.html'].decode()
    for tag, value in [
        ('<link rel="stylesheet" href="app.css">', '<style>' + files['app.css'].decode() + '</style>'),
        ('<script src="engine.js"></script>', '<script>' + files['engine.js'].decode() + '</script>'),
        ('<script src="fflate.js"></script>', '<script>' + zip_js + '</script>'),
        ('<script src="documents.js"></script>', '<script>' + files['documents.js'].decode() + '</script>'),
        ('<script src="app.js"></script>', '<script>' + files['app.js'].decode() + '</script>'),
        ('<script src="regions.js"></script>', '<script>' + files['regions.js'].decode() + '</script>'),
        ('<script src="preview.js"></script>', '<script>' + files['preview.js'].decode() + '</script>'),
    ]:
        if html.count(tag) != 1:
            raise ValueError(tag)
        html = html.replace(tag, value)
    headers = b'''/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/data/parts/*
  Cache-Control: public, max-age=31536000, immutable
'''
    missing = ('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
               '<meta name="viewport" content="width=device-width,initial-scale=1">'
               '<title>映序 OCR · 页面不存在</title><p>页面不存在。<a href="/">返回映序 OCR</a></p></html>')
    distribute('site', 'ocr-pages.zip', {'index.html': html.encode(), '404.html': missing.encode(), '_headers': headers,
                                         **{'data/' + k: v for k, v in data.items()}})
    packed = json.dumps({k: base64.b64encode(v).decode() for k, v in data.items()})
    html = html.replace('<body>', '<body><script>window.packed=' + packed + '</script>')
    distribute('offline', 'ocr-offline.zip', {'index.html': html.encode()})
    names = ['ocr-pages.zip', 'ocr-offline.zip']
    (OUT / 'SHA256SUMS').write_bytes(''.join(
        f'{hashlib.sha256((OUT / name).read_bytes()).hexdigest()}  {name}\n' for name in names
    ).encode())


if __name__ == '__main__':
    main()
