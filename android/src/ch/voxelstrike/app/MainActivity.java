package ch.voxelstrike.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int FILE_REQ = 1001;
    private static final int EXPORT_REQ = 1002;
    private static final String GAME_URL = "file:///android_asset/www/index.html";
    private String pendingExport;
    private WebView webView;
    private LanServer lanServer;
    private ValueCallback<Uri[]> fileCallback;
    private long lastBackMs = 0L;

    private final AppUpdates updates = new AppUpdates(this, status -> {
        if (webView != null && GAME_URL.equals(webView.getUrl()) && !isDestroyed()) {
            webView.evaluateJavascript("gameUpdates.nativeStatus(" + org.json.JSONObject.quote(status) + ")", null);
        }
    });

    public class LanBridge {
        @JavascriptInterface
        public boolean isPreview() { return !"ch.voxelstrike.app".equals(getPackageName()); }

        @JavascriptInterface
        public void downloadUpdate(String version, String sha) {
            runOnUiThread(() -> updates.download(version, sha));
        }

        @JavascriptInterface
        public void installUpdate() {
            runOnUiThread(() -> updates.install());
        }

        @JavascriptInterface
        public void touchFeedback(boolean accent) {
            runOnUiThread(() -> {
                if (webView != null && webView.isShown() && webView.hasWindowFocus()) {
                    webView.performHapticFeedback(accent ? HapticFeedbackConstants.VIRTUAL_KEY
                            : HapticFeedbackConstants.CLOCK_TICK);
                }
            });
        }

        @JavascriptInterface
        public boolean available() { return true; }
        @JavascriptInterface
        public String startServer(int port) { return lanServer.start(port); }
        @JavascriptInterface
        public void stopServer() { lanServer.stop(); }
        @JavascriptInterface
        public void setRoomInfo(String name, String mode) { lanServer.setRoomInfo(name, mode); }
        @JavascriptInterface
        public void setRoomConfig(String name, String mode, int max, boolean headless) { lanServer.setRoomConfig(name, mode, max, headless); }
        @JavascriptInterface
        public String getStats() { return lanServer.getStatsJson(); }
        @JavascriptInterface
        public String getUrls() { return lanServer.getUrlsJson(); }
        @JavascriptInterface
        public void startScan() { lanServer.startScan(); }
        @JavascriptInterface
        public void stopScan() { lanServer.stopScan(); }
        @JavascriptInterface
        public String getDiscovered() { return lanServer.getDiscoveredJson(); }

        @JavascriptInterface
        public void saveJson(String name, String json) {
            if (name == null || !name.matches("voxel-strike-(profil|auto|[1-3])[.]json")
                    || json == null || json.length() > 12000000 || !json.startsWith("{")) return;
            runOnUiThread(() -> chooseExport(name, json));
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        requestHighRefreshRate();

        lanServer = new LanServer(this);
        webView = new WebView(this);
        webView.addJavascriptInterface(new LanBridge(), "AndroidLan");
        webView.setBackgroundColor(0xFF08131F);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        // WebGL und die erste Insel entstehen vor dem ersten sichtbaren WebView-Bild.
        final View launch = getLayoutInflater().inflate(R.layout.launch, null);
        // Nur die mitgelieferte Oberfläche erhält Zugriff auf die App-Funktionen.
        webView.setWebViewClient(new WebViewClient() {
            private long generation;

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                // Ein neues Dokument übernimmt keinen laufenden Server.
                // Bei normaler Rückkehr zum Titel stoppt ihn das Spiel direkt.
                if (GAME_URL.equals(url)) {
                    generation++;
                    launch.setVisibility(View.VISIBLE);
                    lanServer.stopScan();
                    lanServer.stop();
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!GAME_URL.equals(url) || isDestroyed()) return;
                view.postVisualStateCallback(generation, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        if (requestId == generation && !isDestroyed()) launch.setVisibility(View.GONE);
                    }
                });
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !GAME_URL.equals(request.getUrl().toString());
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), FILE_REQ);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        setContentView(webView);
        addContentView(launch, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        enterFullscreen();
        webView.loadUrl(GAME_URL);
    }

    // Android WebView unterstützt keine Downloads über Blob-URLs.
    private void chooseExport(String name, String json) {
        if (isFinishing() || isDestroyed() || pendingExport != null) return;
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, name);
        pendingExport = json;
        try {
            startActivityForResult(create, EXPORT_REQ);
        } catch (Exception e) {
            pendingExport = null;
            Toast.makeText(this, "Dateiauswahl nicht verfügbar", Toast.LENGTH_SHORT).show();
        }
    }

    private void writeExport(Uri uri, String json) {
        new Thread(() -> {
            boolean saved = false;
            try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                if (stream != null) {
                    stream.write(json.getBytes(StandardCharsets.UTF_8));
                    stream.flush();
                    saved = true;
                }
            } catch (IOException | RuntimeException e) {
                saved = false;
            }
            String message = saved ? "Datei exportiert" : "Export fehlgeschlagen";
            runOnUiThread(() -> {
                if (!isDestroyed()) Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
            });
        }, "Spielstand-Export").start();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == EXPORT_REQ) {
            String json = pendingExport;
            pendingExport = null;
            Uri uri = data != null ? data.getData() : null;
            if (res == RESULT_OK && uri != null) {
                if (json != null && "content".equals(uri.getScheme())) writeExport(uri, json);
                else Toast.makeText(this, "Bitte Export wiederholen", Toast.LENGTH_SHORT).show();
            }
            return;
        }
        if (req == FILE_REQ && fileCallback != null) {
            Uri[] out = WebChromeClient.FileChooserParams.parseResult(res, data);
            fileCallback.onReceiveValue(out);
            fileCallback = null;
        }
    }

    @SuppressWarnings("deprecation")
    private void requestHighRefreshRate() {
        try {
            Display d = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? getDisplay()
                : getWindowManager().getDefaultDisplay();
            if (d == null) return;
            Display.Mode cur = d.getMode();
            Display.Mode best = cur;
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth()
                        && m.getPhysicalHeight() == cur.getPhysicalHeight()
                        && m.getRefreshRate() > best.getRefreshRate()) {
                    best = m;
                }
            }
            if (best != null && best.getModeId() != cur.getModeId()) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(lp);
            }
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void enterFullscreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            View decor = getWindow().getDecorView();
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            );
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterFullscreen();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        enterFullscreen();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (lanServer != null) {
            lanServer.stopScan();
            lanServer.stop();
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
            "(function(){return typeof menuBack==='function'&&menuBack()?'ok':'exit';})()",
            val -> {
                if (val != null && val.contains("ok")) return;
                long now = System.currentTimeMillis();
                if (now - lastBackMs < 2000L) {
                    finish();
                } else {
                    lastBackMs = now;
                    Toast.makeText(MainActivity.this, "Nochmals Zurück zum Beenden", Toast.LENGTH_SHORT).show();
                }
            }
        );
    }
}
