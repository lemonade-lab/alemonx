package com.alemonjs.x.mobile;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.FrameLayout;
import org.json.JSONArray;
import org.json.JSONException;

/** The host owns the insets, including fixed web overlays and the soft keyboard. */
final class SafeArea extends FrameLayout {
    private final Window window;
    private final View rail;
    private final int initialColor;
    private WebMessagePort palette;
    private int iconMode = -1;
    private int railWidth;

    SafeArea(Activity activity) {
        super(activity);
        window = activity.getWindow();
        boolean dark = (getResources().getConfiguration().uiMode &
            android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        initialColor = dark ? 0xff211e19 : 0xfffcfaf7;
        setBackgroundColor(initialColor);
        rail = new View(activity);
        addView(rail, new LayoutParams(0, LayoutParams.MATCH_PARENT));

        WindowManager.LayoutParams attrs = window.getAttributes();
        attrs.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
            ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        window.setAttributes(attrs);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setStatusBarContrastEnforced(false);
        window.setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        } else {
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        post(() -> setIcons(initialColor));
        setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = Build.VERSION.SDK_INT >= 30
                ? insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime() | WindowInsets.Type.mandatorySystemGestures())
                : insets.getSystemWindowInsets();
            // Some Android 13 ROMs consume the side cutout before dispatch to the content view.
            DisplayCutout notch = getDisplay() == null ? null : getDisplay().getCutout();
            if (notch == null) notch = insets.getDisplayCutout();
            int left = Math.max(safe.left, notch == null ? 0 : notch.getSafeInsetLeft());
            int top = Math.max(safe.top, notch == null ? 0 : notch.getSafeInsetTop());
            int right = Math.max(safe.right, notch == null ? 0 : notch.getSafeInsetRight());
            int bottom = Math.max(safe.bottom, notch == null ? 0 : notch.getSafeInsetBottom());
            view.setPadding(left, top, right, bottom);
            layoutRail();
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED
                : insets.consumeSystemWindowInsets().consumeDisplayCutout();
        });
        setClipToPadding(false);
    }

    private void layoutRail() {
        LayoutParams layout = (LayoutParams)rail.getLayoutParams();
        layout.width = railWidth == 0 ? 0 : railWidth + getPaddingLeft();
        layout.setMargins(-getPaddingLeft(), -getPaddingTop(), 0, -getPaddingBottom());
        rail.setLayoutParams(layout);
    }

    void mountBehind(View view, View cover) {
        addView(view, indexOfChild(cover), new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        view.setBackgroundColor(initialColor);
        view.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }

    void show(View content) {
        if (getChildCount() > 1) removeViewAt(1);
        addView(content, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        content.setBackgroundColor(initialColor);
        requestApplyInsets();
    }

    private void setIcons(int color) {
        int mode = Color.luminance(color) > 0.179 ? 1 : 0;
        if (mode == iconMode) return;
        iconMode = mode;
        if (Build.VERSION.SDK_INT >= 30) {
            int bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController controller = getWindowInsetsController();
            if (controller != null) controller.setSystemBarsAppearance(mode == 1 ? bars : 0, bars);
        } else {
            View decor = window.getDecorView();
            int bars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~bars) | (mode * bars));
        }
    }

    // Only the workbench origin receives the write-only palette port.
    void followTheme(WebView browser, String origin, Runnable ready) {
        close();
        WebMessagePort[] pair = browser.createWebMessageChannel();
        palette = pair[0];
        palette.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                if (port != palette) return;
                if ("ready".equals(message.getData())) {
                    browser.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                        @Override public void onComplete(long id) {
                            if (port == palette) ready.run();
                        }
                    });
                    return;
                }
                try {
                    JSONArray data = new JSONArray(message.getData());
                    int panel = Color.parseColor(data.getString(0));
                    int strip = Color.parseColor(data.getString(1));
                    int width = Math.round((float)data.getDouble(2));
                    if (width < 0 || width > getWidth()) return;
                    setBackgroundColor(panel);
                    setIcons(panel);
                    rail.setBackgroundColor(strip);
                    railWidth = width;
                    layoutRail();
                } catch (JSONException | IllegalArgumentException ignored) {
                    // The launch surface remains visible until the theme is initialized.
                }
            }
        });
        browser.evaluateJavascript("""
            (() => {
              window.addEventListener('message', function connect(event) {
                if (event.data !== 'alx:surfaces' || !event.ports.length) return
                window.removeEventListener('message', connect)
                const channel = event.ports[0]
                let previous = ''
                let presented = false
                let currentRail
                const resize = new ResizeObserver(() => sync())
                const sync = () => {
                  // Keep both the HTML shell and React's loading fallbacks covered.
                  if (!presented && document.querySelector(
                    '.dashboard-window, .auth-gate section, #root [role="alert"], #startup-retry:not([hidden])'
                  )) {
                    presented = true
                    channel.postMessage('ready')
                  }
                  const style = getComputedStyle(document.documentElement)
                  const rail = document.querySelector('.workbench-tool-rail')
                  if (currentRail !== rail) {
                    if (currentRail) resize.unobserve(currentRail)
                    currentRail = rail
                    if (rail) resize.observe(rail)
                  }
                  const state = JSON.stringify([
                    style.getPropertyValue('--theme-surface-panel').trim(),
                    style.getPropertyValue('--theme-surface-rail').trim(),
                    (rail?.offsetWidth || 0) * devicePixelRatio
                  ])
                  if (state !== previous) channel.postMessage(state)
                  previous = state
                }
                new MutationObserver(sync).observe(document.documentElement,
                  { attributes: true, attributeFilter: ['data-theme','style','class'] })
                resize.observe(document.body)
                const watch = new MutationObserver(() => {
                  if (!presented || !currentRail?.isConnected) sync()
                })
                watch.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['hidden']})
                sync()
              })
            })()
            """, ignored -> browser.postWebMessage(new WebMessage("alx:surfaces",
                new WebMessagePort[]{pair[1]}), Uri.parse(origin)));
    }

    void close() {
        if (palette != null) palette.close();
        palette = null;
    }
}
