package com.alemonjs.x.mobile;

import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** The same surface covers environment preparation and the first WebView frame. */
final class LaunchScreen extends LinearLayout {
    private final TextView status;
    private final ProgressBar progress;
    private final Button retry;

    LaunchScreen(Context context, Runnable onRetry) {
        super(context);
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        int accent = dark ? 0xfffac77d : 0xff994e0d;
        setOrientation(VERTICAL);
        setGravity(Gravity.CENTER);
        setPadding(dp(24), dp(12), dp(24), dp(12));
        setClickable(true);

        ImageView logo = new ImageView(context);
        logo.setImageResource(context.getApplicationInfo().icon);
        addView(logo, dp(76), dp(76));

        TextView title = new TextView(context);
        title.setText(context.getApplicationInfo().loadLabel(context.getPackageManager()));
        title.setGravity(Gravity.CENTER);
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(dark ? 0xffe6ddd0 : 0xff302a22);
        title.setPadding(0, dp(14), 0, dp(20));
        addView(title);

        progress = new ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true);
        progress.setIndeterminateTintList(ColorStateList.valueOf(accent));
        addView(progress, dp(168), dp(6));

        status = new TextView(context);
        status.setGravity(Gravity.CENTER);
        status.setTextColor(dark ? 0xffc6bdb2 : 0xff756b60);
        status.setTextSize(14);
        status.setPadding(0, dp(10), 0, dp(10));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        addView(status);

        retry = new Button(context);
        retry.setText("重试");
        retry.setTextColor(accent);
        retry.setOnClickListener(view -> onRetry.run());
        addView(retry);
        update("正在检查运行环境…", false);
    }

    void update(String text, boolean failed) {
        if (!text.contentEquals(status.getText())) status.setText(text);
        progress.setVisibility(failed ? GONE : VISIBLE);
        retry.setVisibility(failed ? VISIBLE : GONE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
