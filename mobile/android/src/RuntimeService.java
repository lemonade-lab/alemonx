package com.alemonjs.x.mobile;

import android.app.*;
import android.content.Intent;
import android.os.IBinder;
import android.util.Log;
import java.io.*;
import java.util.*;

public final class RuntimeService extends Service {
    static volatile String url, session;
    static volatile String status = "正在检查运行环境…";
    static volatile boolean failed;
    private volatile Process child;
    private volatile boolean stopping;
    private static final String CHANNEL = "local-runtime";

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "本地运行环境", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 0, new Intent(this, RuntimeService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
        startForeground(1, new Notification.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("ALemonX 本地服务").setContentIntent(open)
            .addAction(new Notification.Action.Builder(null, "停止", stop).build()).build());
    }

    private Thread worker;
    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if ("stop".equals(intent.getAction())) {
            stopping = true;
            if (child != null) {
                try { child.getOutputStream().close(); } catch (IOException ignored) {}
            }
            if (worker == null) stopSelf();
        } else if (worker == null) {
            status = "正在检查运行环境…";
            failed = false;
            worker = new Thread(this::launch, "alx-host");
            worker.start();
        }
        return START_NOT_STICKY;
    }

    private void launch() {
        try {
            session = UUID.randomUUID().toString();
            child = new Debian(this).start(session);
            if (stopping) child.getOutputStream().close();
            try (BufferedReader lines = new BufferedReader(new InputStreamReader(child.getInputStream()))) {
                String line;
                String marker = "ALX_DESKTOP_READY=";
                while ((line = lines.readLine()) != null) {
                    if (line.startsWith("ALX_MOBILE_STATUS=")) Log.i("ALX", line);
                    if (line.startsWith(marker + "127.0.0.1:")) {
                        url = "http://" + line.substring(marker.length()).trim() + "/";
                        Log.i("ALX", "本地服务已就绪");
                    }
                }
            }
            throw new IOException("X 已退出，退出码 " + child.waitFor());
        } catch (Exception error) {
            status = stopping ? "已停止本地服务" : "启动失败：" + error.getMessage();
            Log.e("ALX", status);
        } finally {
            getMainExecutor().execute(() -> {
                url = null;
                worker = null;
                stopping = false;
                failed = true;
                stopSelf();
            });
        }
    }
}
