package com.alemonjs.x.mobile;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.*;
import android.view.View;

public final class MainActivity extends Activity {
    private WebView browser;
    private SafeArea surface;
    private LaunchScreen loading;
    private final Runnable timeout = () -> fail("工作台连接超时，请重试");

    private void launch() {
        surface.removeCallbacks(connect);
        surface.removeCallbacks(timeout);
        loading.update("正在检查运行环境…", false);
        if (RuntimeService.url == null) {
            if (RuntimeService.failed) {
                RuntimeService.status = "正在检查运行环境…";
                RuntimeService.failed = false;
            }
            startForegroundService(new Intent(this, RuntimeService.class));
        }
        surface.post(connect);
    }

    private final Runnable connect = new Runnable() {
        @Override public void run() {
            String url = RuntimeService.url;
            if (url == null) {
                if (RuntimeService.failed) {
                    fail(RuntimeService.status);
                    return;
                }
                loading.update(RuntimeService.status, false);
            } else if (browser == null) {
                openWorkbench(url);
            }
            if (loading.getParent() != null) surface.postDelayed(this, 180);
        }
    };

    private void openWorkbench(String url) {
        loading.update("正在打开工作台…", false);
        WebView view = new WebView(this);
        browser = view;
        view.getSettings().setUserAgentString(
            view.getSettings().getUserAgentString() + " ALemonXMobile/1.0");
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView page, String address) {
                if (page != browser || !address.startsWith(url)) return;
                surface.followTheme(page, url, () -> {
                    if (page != browser || loading.getParent() == null) return;
                    surface.removeCallbacks(connect);
                    surface.removeCallbacks(timeout);
                    page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
                    surface.removeView(loading);
                });
            }
            @Override public void onReceivedError(WebView page, WebResourceRequest request, WebResourceError error) {
                if (page == browser && request.isForMainFrame()) fail("暂时无法连接工作台");
            }
            @Override public void onReceivedHttpError(WebView page, WebResourceRequest request, WebResourceResponse response) {
                if (page == browser && request.isForMainFrame()) fail("工作台响应异常：" + response.getStatusCode());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView page, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(url);
            }
        });
        surface.mountBehind(view, loading);
        surface.postDelayed(timeout, 45000);
        CookieManager.getInstance().setCookie(url, "alx_mobile=" + RuntimeService.session +
            "; Path=/; HttpOnly; SameSite=Strict", ok -> {
                if (browser != view) return;
                if (ok) view.loadUrl(url);
                else fail("无法建立工作台会话");
            });
    }

    private void fail(String reason) {
        surface.removeCallbacks(connect);
        surface.removeCallbacks(timeout);
        discardBrowser();
        if (loading.getParent() == null) surface.show(loading);
        loading.update(reason, true);
    }

    private void discardBrowser() {
        surface.close();
        WebView old = browser;
        browser = null;
        if (old != null) {
            surface.removeView(old);
            old.destroy();
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        surface = new SafeArea(this);
        setContentView(surface);
        loading = new LaunchScreen(this, this::launch);
        surface.show(loading);
        launch();
    }

    @Override public void onResume() {
        super.onResume();
        if (browser != null && RuntimeService.url == null && RuntimeService.failed) {
            fail(RuntimeService.status);
        }
    }

    @Override public void onDestroy() {
        surface.removeCallbacks(connect);
        surface.removeCallbacks(timeout);
        discardBrowser();
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        WebView page = browser;
        if (page == null || loading.getParent() != null) {
            super.onBackPressed();
            return;
        }
        // Let the topmost modal consume Back before traversing web history.
        page.evaluateJavascript("""
            !document.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', code: 'Escape', bubbles: true, cancelable: true
            }))
            """, handled -> {
                if (page != browser || isFinishing() || "true".equals(handled)) return;
                if (page.canGoBack()) page.goBack();
                else moveTaskToBack(true);
            });
    }
}
