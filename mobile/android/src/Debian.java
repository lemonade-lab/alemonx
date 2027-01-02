package com.alemonjs.x.mobile;

import android.content.Context;
import java.io.*;
import java.nio.file.Files;
import java.util.*;

final class Debian {
    private final Context app;
    private final File base, bin, root, state, tmp;
    private final String nativeDir;

    Debian(Context context) {
        app = context;
        base = app.getFilesDir();
        bin = new File(base, "bin");
        root = new File(base, "debian");
        state = new File(base, "data");
        tmp = new File(base, "tmp");
        nativeDir = app.getApplicationInfo().nativeLibraryDir;
    }

    private void copy(String name, File target) throws IOException {
        File stage = new File(target + ".partial");
        try (InputStream input = app.getAssets().open(name);
             OutputStream output = new FileOutputStream(stage)) {
            byte[] buffer = new byte[262144];
            int n;
            while ((n = input.read(buffer)) >= 0) output.write(buffer, 0, n);
        }
        if (!stage.renameTo(target)) throw new IOException("写入失败 " + name);
    }

    private ProcessBuilder host(List<String> args) {
        ProcessBuilder builder = new ProcessBuilder(args).directory(base).redirectErrorStream(true);
        Map<String,String> env = builder.environment();
        env.put("LD_LIBRARY_PATH", nativeDir + ":" + bin);
        env.put("PROOT_LOADER", nativeDir + "/libloader.so");
        env.put("PROOT_TMP_DIR", tmp.getPath());
        env.put("TMPDIR", tmp.getPath());
        return builder;
    }

    private void install() throws Exception {
        for (File dir : new File[]{bin, state, tmp, new File(base,"shm"), new File(base,"run")}) {
            Files.createDirectories(dir.toPath());
        }
        String version;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(app.getAssets().open("version")))) {
            version = reader.readLine();
        }
        File ready = new File(base, "ready-" + version);
        if (!ready.exists()) {
            RuntimeService.status = "正在准备运行环境…";
            for (String name : app.getAssets().list("bin")) copy("bin/"+name, new File(bin,name));
            File archive = new File(base,"rootfs.tar.zst");
            copy("rootfs-arm64.tar.zst", archive);
            File tar = new File(base,"rootfs.tar");
            File log = new File(base,"unpack.log");
            Process decompress = host(Arrays.asList("/system/bin/linker64",bin+"/zstd","-d","-q","-f",
                archive.getPath(),"-o",tar.getPath())).redirectOutput(log).start();
            if (decompress.waitFor() != 0) throw new IOException("运行包解压失败，请查看 unpack.log");
            archive.delete();
            File stage = new File(base,"debian-"+version);
            Files.createDirectories(stage.toPath());
            Process unpack = host(Arrays.asList("/system/bin/linker64", bin+"/bsdtar",
                "--exclude=*/dev/*", "--no-same-owner", "--no-same-permissions", "--no-acls",
                "--no-xattrs", "--no-fflags", "-xf", tar.getPath(), "-C", stage.getPath()))
                .redirectOutput(new File(base,"unpack.log")).start();
            if (unpack.waitFor() != 0) throw new IOException("Debian 解压失败，请查看 unpack.log");
            if (!stage.renameTo(root)) throw new IOException("无法切换 Debian 目录");
            tar.delete();
            ready.createNewFile();
        }
        File alx = new File(base,"alx");
        File marker = new File(base,"app-version");
        String build = String.valueOf(app.getPackageManager().getPackageInfo(app.getPackageName(),0).lastUpdateTime);
        if (!alx.exists() || !marker.exists() || !build.equals(new String(Files.readAllBytes(marker.toPath())))) {
            RuntimeService.status = "正在更新工作台…";
            copy("alx",alx);
            if (!alx.setExecutable(true)) throw new IOException("无法设置 X 执行权限");
            Files.write(marker.toPath(),build.getBytes());
        }
        Files.write(new File(base,"hosts").toPath(),"127.0.0.1 localhost\n::1 localhost\n".getBytes());
        Files.write(new File(base,"resolv.conf").toPath(),"nameserver 223.5.5.5\nnameserver 1.1.1.1\n".getBytes());
    }

    // Keep this layer independent of the installed Debian and persistent workspace.
    // Existing installations get the same renderer as a fresh installation.
    private File renderer() throws Exception {
        String version;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(app.getAssets().open("render.version")))) {
            version = reader.readLine();
        }
        File installed = new File(base,"render-" + version);
        if (installed.isDirectory()) return installed;
        RuntimeService.status = "正在准备字体和浏览器…";
        File archive = new File(tmp,"render.tar.zst");
        File tar = new File(tmp,"render.tar");
        File log = new File(base,"render-install.log");
        File stage = Files.createTempDirectory(base.toPath(), ".render-").toFile();
        try {
            copy("render.tar.zst",archive);
            Process decompress = host(Arrays.asList("/system/bin/linker64",bin+"/zstd","-d","-q","-f",
                archive.getPath(),"-o",tar.getPath())).redirectOutput(log).start();
            if (decompress.waitFor() != 0) throw new IOException("字体及浏览器运行包解压失败");
            Process unpack = host(Arrays.asList("/system/bin/linker64", bin+"/bsdtar",
                "--no-same-owner", "--no-same-permissions", "--no-acls", "--no-xattrs", "--no-fflags",
                "-xf", tar.getPath(), "-C", stage.getPath())).redirectOutput(log).start();
            if (unpack.waitFor() != 0 || !new File(stage,"usr/bin/fc-list").canExecute()
                    || !new File(stage,"usr/bin/chromium").canExecute())
                throw new IOException("中文字体及浏览器运行包不完整");
            Files.move(stage.toPath(), installed.toPath());
            return installed;
        } finally {
            archive.delete();
            tar.delete();
        }
    }

    Process start(String session) throws Exception {
        install();
        File renderer = renderer();
        copy("bot-ready.cjs", new File(state, "bot-ready.cjs"));
        File bots = new File(state, "workspace/bots");
        Files.createDirectories(bots.toPath());
        File bot = new File(bots, "alemonb");
        // Never overlay an existing project, including one created in an earlier build.
        if (Files.exists(bot.toPath(), java.nio.file.LinkOption.NOFOLLOW_LINKS)
                && !new File(bot, ".alx-seed").isFile()) {
            bot = new File(bots, "alemonb-offline");
        }
        SeedUpgrade upgrade = new SeedUpgrade(state.toPath(), bot.toPath());
        boolean updateSeed = upgrade.required();
        if (updateSeed || !Files.exists(bot.toPath(), java.nio.file.LinkOption.NOFOLLOW_LINKS)) {
            RuntimeService.status = "正在准备机器人工作区…";
            File seed = new File(tmp, "bot.tar");
            copy("bot.tar", seed);
            File stage = Files.createTempDirectory(bots.toPath(), ".seed-").toFile();
            Process unpack = host(Arrays.asList("/system/bin/linker64", bin+"/bsdtar",
                "--no-same-owner", "--no-same-permissions", "--no-acls", "--no-xattrs", "--no-fflags",
                "-xf", seed.getPath(), "-C", stage.getPath())).redirectOutput(new File(base,"bot-install.log")).start();
            if (unpack.waitFor() != 0) throw new IOException("默认机器人解压失败");
            if (!new File(stage, ".alx-seed").isFile() || !new File(stage,"node_modules/alemonjs/package.json").isFile())
                throw new IOException("机器人离线包不完整");
            if (updateSeed) upgrade.install(stage.toPath());
            else Files.move(stage.toPath(), bot.toPath());
            seed.delete();
        }
        // Earlier seed builds shipped the desktop PM2 entry without offline PM2.
        // Keep any edited configuration, and preserve the original alongside the seed.
        File pm2 = new File(bot,"pm2.config.cjs");
        if (new File(bot,".alx-seed").isFile() && pm2.isFile() && pm2.length() < 32768
                && !new File(bot,".alx-pm2-template").exists()) {
            byte[] hash = java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(pm2.toPath()));
            if (String.format("%064x",new java.math.BigInteger(1,hash)).equals("bc51be6a7564755e9ba87684c986743b88113afde073a890f490b623280204e0")) {
                Files.move(pm2.toPath(), new File(bot,".alx-pm2-template").toPath());
            }
        }
        RuntimeService.status = "正在启动工作台…";
        List<String> args = new ArrayList<>(Arrays.asList(nativeDir+"/libproot_exec.so",
            "--link2symlink","-0","-r",root.getPath()));
        for (String mount : new String[]{"/dev","/dev/pts","/proc","/sys","/proc/self/fd:/dev/fd",
            base+"/shm:/dev/shm",tmp+":/tmp",base+"/hosts:/etc/hosts",base+"/resolv.conf:/etc/resolv.conf",
            renderer+":/opt/alx-render",state+":/runtime-var",base+"/run:/runtime-run",base+"/alx:/usr/local/bin/alx"}) {
            args.add("-b");
            args.add(mount);
        }
        Collections.addAll(args,"-w","/runtime-var","/usr/bin/env","-i","HOME=/root","LANG=C.UTF-8",
            "PATH=/opt/alx-render/usr/bin:/usr/local/bin:/usr/bin:/bin",
            "FONTCONFIG_FILE=/opt/alx-render/fonts.conf","FONTCONFIG_PATH=/opt/alx-render",
            "LD_LIBRARY_PATH=/opt/alx-render/usr/lib/aarch64-linux-gnu",
            "CHROME_BIN=/opt/alx-render/usr/bin/chromium","PUPPETEER_EXECUTABLE_PATH=/opt/alx-render/usr/bin/chromium",
            "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/alx-render/usr/bin/chromium","TMPDIR=/tmp","TZ=Asia/Shanghai",
            "ALX_ANDROID_PROOT=1","ALX_ANDROID_BOT="+bot.getName(),"ALX_REDIS_RUNTIME_BIN=/usr/bin/redis-server","ALX_MOBILE_SESSION="+session,
            "/usr/local/bin/alx","serve","--desktop","--host","127.0.0.1","--port","0",
            "--workspace","/runtime-var/workspace");
        if (new File(renderer,"verify.sh").isFile()) {
            int start = args.indexOf("/usr/local/bin/alx");
            args.addAll(start, Arrays.asList("/bin/sh","/opt/alx-render/verify.sh"));
        }
        return host(args).start();
    }
}
