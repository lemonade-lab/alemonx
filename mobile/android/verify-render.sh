#!/bin/sh
# Only included in verification builds; run once per installation.
if [ ! -e /runtime-run/render-verified ]; then
    (
        unset ALX_MOBILE_SESSION
        cd /tmp || exit 1
        printf '%s\n' 'ALX_MOBILE_STATUS=渲染实测开始'
        for face in 'sans-serif:lang=zh-cn' ':charset=1f600' 'Liberation Sans'; do
            echo "ALX_MOBILE_STATUS=$(fc-match -f '%{file}' "$face" 2>&1 | head -c 175)"
        done
        echo "ALX_MOBILE_STATUS=中文字体 $(fc-list :lang=zh family 2>&1 | head -c 140)"
        echo "ALX_MOBILE_STATUS=Chrome $(timeout 12 chromium --version 2>&1 | head -c 160)"
        env -u ALX_ANDROID_BOT alx doctor 2>&1 | grep -E '系统字体|浏览器' | sed 's/^/ALX_MOBILE_STATUS=/'
        printf '%s' '<!doctype html><meta charset="utf-8"><style>body{font:36px sans-serif}</style><p>修仙在线 · 中文机器人 🍋</p>' >render.html
        timeout 35 chromium --headless --user-data-dir=/tmp/alx-render-test --screenshot=/tmp/alx-check.png --window-size=720,240 file:///tmp/render.html >/tmp/alx-check.log 2>&1
        if [ -s /tmp/alx-check.png ]; then
            echo "ALX_MOBILE_STATUS=中文截图就绪 $(wc -c </tmp/alx-check.png)"
            touch /runtime-run/render-verified
        else
            sed -n '1,6s/^/ALX_MOBILE_STATUS=/p' /tmp/alx-check.log
        fi
    ) &
fi
exec "$@"
