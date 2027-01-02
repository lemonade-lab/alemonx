"""Build a cold-start seed from the same template and lockfile as desktop X."""
import base64
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile

base = Path(__file__).resolve().parent
bot = base.parents[1] / 'internal/cli/resources/templates/bot'
out = base / 'build'
archive = out / 'assets/bot.tar'
with tempfile.TemporaryDirectory(dir=out) as work:
    stage = Path(work)
    for name in ('index.js', 'package.json', 'yarn.lock', 'alemon.config.yaml'):
        shutil.copyfile(bot/name, stage/name)
    subprocess.run(['yarn','install','--ignore-scripts','--frozen-lockfile','--non-interactive',
                    '--ignore-optional','--production=false'],cwd=stage,check=True)
    modules = stage/'node_modules'
    # Yarn selects the build host's optional canvas binding. Pin the guest ABI instead.
    name = '@napi-rs/canvas-linux-arm64-gnu'
    lock = (stage/'yarn.lock').read_text()
    stanza = next(x for x in lock.split('\n\n') if x.startswith('"'+name+'@'))
    version = json.loads(stanza.splitlines()[1].split()[1])
    expected = re.search(r'integrity sha512-(\S+)',stanza)[1]
    native = out/'canvas.tgz'
    def valid():
        return native.exists() and hashlib.sha512(native.read_bytes()).digest() == base64.b64decode(expected)
    if not valid():
        url = f'https://registry.npmjs.org/{name}/-/canvas-linux-arm64-gnu-{version}.tgz'
        subprocess.run(['curl','-fsSL','--retry','3',url,'-o',native],check=True)
    if not valid():
        raise ValueError('ARM64 canvas 校验失败')
    (modules/name).mkdir(parents=True,exist_ok=True)
    subprocess.run(['tar','-xzf',native,'--strip-components=1','-C',modules/name],check=True)
    for lib in modules.rglob('*.node'):
        if lib.read_bytes()[:20][18:20] != b'\xb7\x00':
            raise ValueError(f'非 ARM64 模块 {lib.name}')
    (stage/'packages').mkdir()
    (stage/'.alx-seed').write_text(''.join(hashlib.sha256((stage/name).read_bytes()).hexdigest()+'\n'
        for name in ('package.json','yarn.lock','index.js')))
    with tarfile.open(archive.with_suffix('.partial'),'w') as tar:
        tar.add(stage,arcname='.')
    archive.with_suffix('.partial').replace(archive)
