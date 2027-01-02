package com.alemonjs.x.mobile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.nio.charset.StandardCharsets;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.List;

/** Upgrade just the packaged 2.2.1 dependency tree; never replace a robot directory. */
final class SeedUpgrade {
    // SHA-256 of the three-line .alx-seed marker shipped with the original console.
    private static final String ORIGINAL = "a056a441255186b47f6c72027569b8d04e95081cf6e1c72708e558b43919e5a3";
    private static final List<String> FILES = Arrays.asList("package.json", "yarn.lock", "index.js");
    private final Path bot, backup, pending;

    SeedUpgrade(Path state, Path bot) {
        this.bot = bot;
        backup = state.resolve("seed-backups").resolve(bot.getFileName() + "-2.2.1");
        pending = backup.resolve("pending");
    }

    private static boolean exists(Path path) {
        return Files.exists(path, LinkOption.NOFOLLOW_LINKS);
    }

    boolean required() throws IOException, NoSuchAlgorithmException {
        if (exists(pending)) {
            finish();
            return false;
        }
        Path marker = bot.resolve(".alx-seed");
        if (exists(backup) || Files.isSymbolicLink(bot)
                || !Files.isRegularFile(marker, LinkOption.NOFOLLOW_LINKS) || Files.size(marker) != 195)
            return false;
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        byte[] signature = Files.readAllBytes(marker);
        if (!ORIGINAL.equals(hex(sha.digest(signature)))) return false;
        StringBuilder current = new StringBuilder();
        for (String name : FILES) {
            Path file = bot.resolve(name);
            if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || Files.size(file) > 1024 * 1024)
                return false;
            current.append(hex(sha.digest(Files.readAllBytes(file)))).append('\n');
        }
        String[] plugins = bot.resolve("packages").toFile().list();
        return current.toString().equals(new String(signature, StandardCharsets.US_ASCII))
                && plugins != null && plugins.length == 0
                && Files.isDirectory(bot.resolve("node_modules"), LinkOption.NOFOLLOW_LINKS);
    }

    private static String hex(byte[] bytes) {
        return String.format(java.util.Locale.ROOT, "%064x", new java.math.BigInteger(1, bytes));
    }

    void install(Path stage) throws IOException {
        Files.createDirectories(backup);
        Files.copy(bot.resolve(".alx-seed"), backup.resolve(".alx-seed"));
        Files.move(stage, pending);
        finish();
    }

    // A process kill between renames leaves the staged files and original
    // dependencies intact. Resume before any robot process can start.
    private void finish() throws IOException {
        for (String name : Arrays.asList("node_modules", "package.json", "yarn.lock")) {
            Path incoming = pending.resolve(name);
            if (!exists(incoming)) continue;
            Path saved = backup.resolve(name);
            if (!exists(saved)) Files.move(bot.resolve(name), saved);
            Files.move(incoming, bot.resolve(name));
        }
        Path marker = pending.resolve(".alx-seed");
        if (exists(marker)) Files.move(marker, bot.resolve(".alx-seed"), StandardCopyOption.REPLACE_EXISTING);
        Files.deleteIfExists(pending.resolve("index.js"));
        Files.deleteIfExists(pending.resolve("alemon.config.yaml"));
        Files.deleteIfExists(pending.resolve("packages"));
        Files.delete(pending);
    }
}
