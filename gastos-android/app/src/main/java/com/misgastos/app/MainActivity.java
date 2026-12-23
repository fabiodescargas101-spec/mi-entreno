package com.misgastos.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import java.io.OutputStream;

/** Muestra la app web empaquetada y le da acceso a Descargas y al widget. */
public class MainActivity extends Activity {
    /** Parte de la app que se abre: "nuevo" (añadir gasto) o "ver" (PIN para el widget). */
    static final String EXTRA_GO = "ir";
    private static final String HOME = "https://appassets.androidplatform.net/gastos/index.html";
    private static final int PICK = 1, CREDENTIAL = 2;
    private WebView web;
    private ValueCallback<Uri[]> picker;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Que los montos no se vean en la lista de apps recientes
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !WebViewAssetLoader.DEFAULT_DOMAIN.equals(r.getUrl().getHost()); // nunca sale de la app
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
                } catch (ActivityNotFoundException e) {
                    picker = null;
                    return false;
                }
                return true;
            }
        });
        // Android 15+ dibuja bajo las barras del sistema y el teclado
        web.setFitsSystemWindows(false);
        View root = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 35) {
            root.setBackgroundColor(getColor(R.color.teal));
            root.setOnApplyWindowInsetsListener((v, in) -> {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
        web.loadUrl(HOME + (saved == null ? target(getIntent()) : "#resumen"));
    }

    private static String target(Intent i) {
        String go = i == null ? null : i.getStringExtra(EXTRA_GO);
        return "nuevo".equals(go) ? "#nuevo" : "ver".equals(go) ? "#ver" : "#resumen";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String to = target(intent);
        if (!to.equals("#resumen")) web.evaluateJavascript("location.hash='" + to + "'", null);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == CREDENTIAL && result == RESULT_OK) web.evaluateJavascript("Pin.reset()", null);
        if (code != PICK || picker == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        picker.onReceiveValue(uri == null ? null : new Uri[]{uri});
        picker = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.appBack && appBack())", closed -> {
            if ("true".equals(closed)) return;
            if (web.canGoBack()) web.goBack();
            else finish();
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private class Bridge {
        @JavascriptInterface
        public void updateWidget(String json) {
            GastosWidget.save(getApplicationContext(), json);
        }

        @JavascriptInterface
        public void revealWidget() {
            GastosWidget.reveal(getApplicationContext());
            leave();
        }

        @JavascriptInterface
        public void leave() {
            runOnUiThread(() -> moveTaskToBack(true));
        }

        /** PIN olvidado: se comprueba el bloqueo del propio teléfono. Falso si no tiene. */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public boolean confirmOwner() {
            Intent i = getSystemService(KeyguardManager.class).createConfirmDeviceCredentialIntent("Mis Gastos", "Confirma que eres tú para crear un PIN nuevo");
            if (i == null) return false;
            runOnUiThread(() -> startActivityForResult(i, CREDENTIAL));
            return true;
        }

        @JavascriptInterface
        public boolean saveFile(String name, String mime, String base64) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, mime);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = null;
            try {
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new java.io.IOException("sin acceso");
                    out.write(Base64.decode(base64, Base64.DEFAULT));
                }
            } catch (Exception e) {
                if (uri != null) getContentResolver().delete(uri, null, null);
                return false;
            }
            // Ofrece abrir o compartir el informe recién guardado
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (!mime.endsWith("json")) runOnUiThread(() -> {
                try {
                    startActivity(Intent.createChooser(view, "Abrir informe"));
                } catch (ActivityNotFoundException ignored) {
                    // El archivo ya está en Descargas
                }
            });
            return true;
        }
    }
}
