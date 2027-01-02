"""Sign with the same local Gradle properties as alemonapp's Android release."""
import os
from pathlib import Path
import subprocess
import sys


def main():
    signer, source, target = sys.argv[1:]
    gradle = Path(os.environ.get('GRADLE_USER_HOME', Path.home() / '.gradle'))
    props = {}
    for line in (gradle / 'gradle.properties').read_text().splitlines():
        name, sep, value = line.strip().partition('=')
        if sep and name.startswith('APP_RELEASE_'):
            props[name] = value.strip()

    app = Path(__file__).resolve().parents[3] / 'alemonapp/android/app'
    key = app / props['APP_RELEASE_STORE_FILE']
    if not key.is_file():
        raise SystemExit('找不到 alemonapp 的 Android 正式签名文件')
    subprocess.run([
        signer, 'sign', '--ks', str(key),
        '--ks-key-alias', props['APP_RELEASE_KEY_ALIAS'],
        '--ks-pass', 'env:ALX_STORE_PASS', '--key-pass', 'env:ALX_KEY_PASS',
        '--out', target, source
    ], check=True, env={
        **os.environ,
        'ALX_STORE_PASS': props['APP_RELEASE_STORE_PASSWORD'],
        'ALX_KEY_PASS': props['APP_RELEASE_KEY_PASSWORD']
    })


if __name__ == '__main__':
    main()
