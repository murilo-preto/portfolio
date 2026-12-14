package dev.mpreto.tarot;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * The tarot section of the website, run from the APK's own assets.
 *
 * WebViewAssetLoader serves assets/site/ (the static export) at a real https
 * origin, so localStorage, fetch and fonts behave as they do on the web, and
 * nothing is fetched from the network. Links to any other host open in the
 * browser. The page reaches two native features through window.TarotApp
 * (lib/tarot/native.ts): printing, and the share sheet for an exported PNG.
 */
public class MainActivity extends Activity {

    static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/tarot/";

    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.ink));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        root.addView(web);
        setContentView(root);
        keepClearOfSystemBars(root);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", new SiteHandler(getAssets()))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignored) {
                    // No browser: the link does nothing.
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "TarotApp");

        if (saved == null || web.restoreState(saved) == null) {
            web.loadUrl(START);
        }

        // Back walks the page's history (section jumps included), then leaves.
        if (Build.VERSION.SDK_INT >= 33) {
            OnBackInvokedCallback back = this::goBack;
            getOnBackInvokedDispatcher()
                    .registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back);
        }
    }

    private void goBack() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    /** Below API 33; from 33 the callback registered in onCreate handles it. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    /**
     * From Android 15 an app is drawn edge to edge, under the status and
     * navigation bars. Pad the page clear of them, and of the keyboard, so the
     * sticky header and the question field stay visible. Before API 30 the
     * window keeps clear of the bars itself. setDecorFitsSystemWindows is
     * deprecated from API 35 only because edge to edge is then the default.
     */
    @SuppressWarnings("deprecation")
    private void keepClearOfSystemBars(FrameLayout root) {
        if (Build.VERSION.SDK_INT < 30) return;
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsets.CONSUMED;
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /**
     * window.TarotApp. Called on a WebView thread, so UI work is posted to the
     * main thread. Only this app's own pages load in the WebView, so only they
     * can call it.
     */
    final class Bridge {

        /** window.print() does nothing in a WebView; this opens the system print dialog. */
        @JavascriptInterface
        public void print(String jobName) {
            runOnUiThread(() -> {
                PrintManager printing = getSystemService(PrintManager.class);
                printing.print(jobName, web.createPrintDocumentAdapter(jobName),
                        new PrintAttributes.Builder().build());
            });
        }

        /** A WebView has no downloads; the reading's PNG goes to the share sheet. */
        @JavascriptInterface
        public void shareImage(String base64Png, String fileName) {
            File dir = new File(getCacheDir(), "shared");
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            String safe = fileName.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safe.endsWith(".png")) safe += ".png";
            File file = new File(dir, safe);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(base64Png, Base64.DEFAULT));
            } catch (IOException | IllegalArgumentException e) {
                return;
            }

            Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("image/png")
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(safe, uri));
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }
    }
}
