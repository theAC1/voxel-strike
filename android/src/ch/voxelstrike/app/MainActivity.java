package ch.voxelstrike.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final int FILE_REQ = 1001;
    private WebView webView;
    private LanServer lanServer;
    private ValueCallback<Uri[]> fileCallback;
    private long lastBackMs = 0L;

    public class LanBridge {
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
        webView.setBackgroundColor(0xFF05070B);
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

        webView.setWebViewClient(new WebViewClient());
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
        enterFullscreen();
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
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
            "(function(){if(typeof MOB!=='undefined'&&MOB.editing){closeTouchEditor(false);return 'ok';}" +
            "if(typeof invOpen!=='undefined'&&invOpen){closeInventory();return 'ok';}" +
            "if(typeof state!=='undefined'&&state==='playing'){pauseGame();return 'ok';}" +
            "if(typeof state!=='undefined'&&state==='paused'){resumeGame();return 'ok';}" +
            "return 'exit';})()",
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
