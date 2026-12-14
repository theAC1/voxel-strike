package ch.voxelstrike.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;
import javax.net.ssl.HttpsURLConnection;

final class AppUpdates {
    interface Listener { void status(String value); }
    private static final String CERT = "8cf75c1cc5afd5abe873e12fecb925ed1d8d86b6829d82f137ca99b9617efecc";
    private static final String BASE = "https://github.com/theAC1/voxel-strike/releases/download/v";
    private final Activity activity;
    private final Listener listener;
    private boolean busy, ready;

    AppUpdates(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
    }

    void download(String version, String sha) {
        if (busy) return;
        if (version == null || !version.matches("[0-9]{1,6}([.][0-9]{1,6}){2}")
                || sha == null || !sha.matches("[0-9a-f]{64}")) {
            listener.status("invalid");
            return;
        }
        busy = true;
        ready = false;
        new Thread(() -> {
            File tmp = null;
            String result = "error";
            try {
                tmp = File.createTempFile("update-", ".apk", activity.getCacheDir());
                if (!sha.equals(fetch(tmp, version)) || !matches(tmp, version)) result = "invalid";
                else if (tmp.renameTo(UpdateProvider.file(activity))) result = "ready";
            } catch (Exception ignored) {
                // Die bisherige Installation bleibt auch bei Abbruch unangetastet.
            } finally {
                if (tmp != null) tmp.delete();
            }
            final String status = result;
            activity.runOnUiThread(() -> {
                busy = false;
                ready = "ready".equals(status);
                listener.status(status);
            });
        }, "Voxel-Update").start();
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte b : bytes) text.append(Integer.toHexString((b & 255) + 256).substring(1));
        return text.toString();
    }

    private static String fetch(File tmp, String version) throws Exception {
        URL url = new URL(BASE + version + "/voxel-strike.apk");
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        for (int i = 0; i < 4; i++) {
            if (!"https".equals(url.getProtocol()) || !("github.com".equals(url.getHost())
                    || "release-assets.githubusercontent.com".equals(url.getHost()))) throw new IOException();
            HttpsURLConnection c = (HttpsURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            try {
                int code = c.getResponseCode();
                if (code >= 301 && code <= 308 && c.getHeaderField("Location") != null) {
                    url = new URL(url, c.getHeaderField("Location"));
                    continue;
                }
                if (code != 200) throw new IOException();
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[32768];
                    int n, total = 0;
                    while ((n = in.read(buf)) != -1) {
                        if ((total += n) > 64 * 1024 * 1024) throw new IOException();
                        hash.update(buf, 0, n);
                        out.write(buf, 0, n);
                    }
                    return hex(hash.digest());
                }
            } finally { c.disconnect(); }
        }
        throw new IOException();
    }

    @SuppressWarnings("deprecation")
    private boolean matches(File tmp, String version) throws Exception {
        PackageManager pm = activity.getPackageManager();
        PackageInfo apk = pm.getPackageArchiveInfo(tmp.getAbsolutePath(), PackageManager.GET_SIGNATURES);
        PackageInfo local = pm.getPackageInfo(activity.getPackageName(), 0);
        return apk != null && "ch.voxelstrike.app".equals(apk.packageName)
                && version.equals(apk.versionName) && apk.versionCode > local.versionCode
                && apk.signatures != null && apk.signatures.length == 1
                && CERT.equals(hex(MessageDigest.getInstance("SHA-256").digest(apk.signatures[0].toByteArray())));
    }

    void install() {
        if (!ready || !UpdateProvider.file(activity).isFile()) {
            listener.status("error");
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
                listener.status("permission");
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())));
                return;
            }
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(UpdateProvider.uri(activity), UpdateProvider.TYPE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (RuntimeException e) {
            listener.status("error");
        }
    }
}
