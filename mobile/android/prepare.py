#!/usr/bin/env python3
"""Prepare the pinned Android/ARM64 bootstrap inputs without importing the RN app."""
from pathlib import Path
import hashlib, os, shutil, subprocess, tempfile, sys

base = Path(__file__).resolve().parent
target = base / 'runtime'
source = Path(os.environ.get('ALEMONAPP_RUNTIME', base.parents[2] / 'alemonapp/android/app/src/main/assets/runtime'))
lock = base / 'runtime.lock'
target.mkdir(exist_ok=True)

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

if sys.argv[1:] == ['--pin']:
    paths = [source / 'bundles/rootfs-arm64.tar.zst', source / 'bundles/chromium-arm64.tar.zst', source / 'bin/proot',
             source / 'bin/bsdtar', source / 'bin/zstd']
    paths.extend(source/'bin'/name for name in (
        'libloader.so libtalloc.so.2 libandroid-shmem.so libiconv.so libcrypto.so.4 '
        'libbz2.so.1.0 libz.so.1 liblzma.so.5 libxml2.so.16 libzstd.so.1'
    ).split())
    lock.write_text(''.join(f'{digest(p)}  {p.relative_to(source)}\n' for p in paths))

entries = [line.split() for line in lock.read_text().splitlines()]
missing = [(sha, name) for sha, name in entries
           if not (target/name).is_file() or digest(target/name) != sha]
with tempfile.TemporaryDirectory(dir=target) as tmp:
    if any(not (source/name).is_file() for _,name in missing):
        url = os.getenv('RUNTIME_ASSETS_URL')
        sha = os.getenv('RUNTIME_ASSETS_SHA256')
        if not url or not sha:
            sys.exit('请设置 ALEMONAPP_RUNTIME 指向旧 runtime，或提供 RUNTIME_ASSETS_URL 和 RUNTIME_ASSETS_SHA256')
        archive = Path(tmp)/'assets.tar.zst'
        subprocess.run(['curl','-fL','--retry','3',url,'-o',archive],check=True)
        if digest(archive) != sha:
            sys.exit('运行包校验失败')
        source = Path(tmp)/'assets'
        source.mkdir()
        subprocess.run(['tar','-xf',archive,'-C',source,*[name for _,name in missing]],check=True)
    for sha,name in missing:
        src = source/name
        if not src.is_file() or digest(src) != sha:
            sys.exit('资源版本不匹配: '+name)
        dest = target/name
        dest.parent.mkdir(exist_ok=True)
        stage = Path(tmp)/dest.name
        if subprocess.run(['cp','-c',src,stage],stderr=subprocess.DEVNULL).returncode:
            shutil.copyfile(src,stage)
        if digest(stage) != sha:
            sys.exit('复制失败: '+name)
        stage.replace(dest)
print(f'运行资源已就绪，共 {len(entries)} 项，本次准备 {len(missing)} 项')
