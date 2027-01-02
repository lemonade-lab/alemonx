"""Fetch the pinned Debian trixie font packages and stage a self-contained Android font set."""
from pathlib import Path
import concurrent.futures, hashlib, os, shutil, subprocess, tempfile
base=Path(__file__).resolve().parent
cache=base/'runtime/fonts'
cache.mkdir(parents=True,exist_ok=True)
def fetch(line):
    sha,name=line.split()
    dest=cache/Path(name).name
    def matches(p):
        if not p.is_file(): return False
        with p.open('rb') as stream:
            return hashlib.file_digest(stream,'sha256').hexdigest()==sha
    if not matches(dest):
        with tempfile.TemporaryDirectory(dir=cache) as tmp:
            stage=Path(tmp)/dest.name
            url=os.environ.get('DEBIAN_MIRROR','https://deb.debian.org/debian').rstrip('/')+'/'+name
            subprocess.run(['curl','-fsSL','--retry','3','--max-time','180',url,'-o',stage],check=True)
            if not matches(stage): raise ValueError('字体资源校验失败 '+dest.name)
            stage.replace(dest)
    return dest
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    packages=list(pool.map(fetch,(base/'fonts.lock').read_text().splitlines()))
print(f'字体运行包校验通过，共 {len(packages)} 项')

def stage_fonts(stage):
    for package in packages:
        prefix = package.name.split('_')[0]
        with tempfile.TemporaryDirectory(dir=stage) as work:
            archive = Path(work)/'data.tar.xz'
            with archive.open('wb') as stream:
                subprocess.run(['ar','p',package,'data.tar.xz'],stdout=stream,check=True)
            subprocess.run(['tar','-xf',archive,'-C',stage],check=True)
    # Keep copyright files, remove desktop utilities and extra CJK weights.
    fonts=stage/'usr/share/fonts'
    for font in fonts.rglob('*.ttc'):
        if font.name not in ('NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'):
            font.unlink()
    for name in ('NotoSansCJK-Regular.ttc','NotoColorEmoji.ttf','LiberationSans-Regular.ttf'):
        if not any(fonts.rglob(name)):
            raise RuntimeError('缺少字体 '+name)

out=base/'build/assets'
chrome=base/'runtime/bundles/chromium-arm64.tar.zst'
fingerprint=hashlib.sha256()
for source in ('fonts.lock','runtime.lock','renderer.py','chromium','fonts.conf'):
    fingerprint.update((base/source).read_bytes())
verify = os.getenv("ALX_RENDER_VERIFY") == "1"
if verify:
    fingerprint.update((base/'verify-render.sh').read_bytes())
version=fingerprint.hexdigest()[:16]
archive=out/'render.tar.zst'
marker=out/'render.version'
if archive.is_file() and marker.is_file() and marker.read_text()==version:
    print('复用字体及浏览器运行包')
else:
    out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        stage=Path(tmp)
        stage_fonts(stage)
        browser=stage/'browser'
        browser.mkdir()
        subprocess.run(['tar','-xf',chrome,'-C',browser,'./lib','./PLAYWRIGHT_EXECUTABLE_PATH',
                        './pw-browsers/chromium_headless_shell-*'],check=True)
        executable=browser/(browser/'PLAYWRIGHT_EXECUTABLE_PATH').read_text().strip()
        if not executable.is_file() or not executable.resolve().is_relative_to(browser):
            raise RuntimeError('Chromium 归档中缺少无头程序')
        executable.chmod(0o755)
        bindir=stage/'usr/bin'
        shutil.copyfile(base/'chromium',bindir/'chromium')
        (bindir/'chromium').chmod(0o755)
        (bindir/'google-chrome').symlink_to('chromium')
        shutil.copyfile(base/'fonts.conf',stage/'fonts.conf')
        if verify:
            shutil.copyfile(base/'verify-render.sh',stage/'verify.sh')
        packed=out/'render.partial'
        env=dict(os.environ,COPYFILE_DISABLE='1')
        subprocess.run(['tar','--zstd','-cf',packed,'-C',stage,'usr','browser','fonts.conf',*(['verify.sh'] if verify else [])],env=env,check=True)
        packed.replace(archive)
        marker.write_text(version)
        print(f'渲染资源打包完成 {archive.stat().st_size/1048576:.1f} MiB')
