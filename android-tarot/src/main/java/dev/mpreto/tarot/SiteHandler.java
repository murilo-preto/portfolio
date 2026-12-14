package dev.mpreto.tarot;

import android.content.res.AssetManager;
import android.webkit.WebResourceResponse;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Serves the static export in assets/site/ the way a static web host would:
 * a directory path gets its index.html (the export uses trailingSlash, so
 * /tarot/jogo/ is tarot/jogo/index.html), a path without an extension is tried
 * as a directory, and a missing file is a 404, which Next's router answers with
 * a full page load.
 */
final class SiteHandler implements WebViewAssetLoader.PathHandler {

    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        // Next's router fetches route payloads as .txt and, in a static
        // export, accepts them as text/plain.
        TYPES.put("txt", "text/plain");
        TYPES.put("js", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("webp", "image/webp");
        TYPES.put("png", "image/png");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("ico", "image/x-icon");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("woff", "font/woff");
    }

    private final AssetManager assets;

    SiteHandler(AssetManager assets) {
        this.assets = assets;
    }

    @Override
    public WebResourceResponse handle(String path) {
        String file = path.isEmpty() || path.endsWith("/") ? path + "index.html" : path;
        InputStream data = open(file);
        if (data == null && extension(file).isEmpty()) {
            file = file + "/index.html";
            data = open(file);
        }
        if (data == null) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        String type = TYPES.getOrDefault(extension(file), "application/octet-stream");
        String charset = type.startsWith("text/") || type.endsWith("json") || type.endsWith("xml")
                ? "utf-8" : null;
        return new WebResourceResponse(type, charset, data);
    }

    private InputStream open(String file) {
        if (file.contains("..")) return null;
        try {
            return assets.open("site/" + file, AssetManager.ACCESS_STREAMING);
        } catch (IOException e) {
            return null;
        }
    }

    private static String extension(String file) {
        int slash = file.lastIndexOf('/');
        int dot = file.lastIndexOf('.');
        return dot > slash ? file.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
    }
}
