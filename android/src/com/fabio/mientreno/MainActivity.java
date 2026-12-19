package com.fabio.mientreno;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Mi Entreno: la app web dentro de un WebView, con respaldo automático, voz y cámara. */
public class MainActivity extends Activity {
    static final String EXTRA_ACTION = "widget_action";
    private static final int REQ_HEALTH = 9;
    private String pendingAction;
    private static final int REQ_FILE = 7;
    private static final String DOWNLOADS = "content://media/external/downloads";
    private static final String BACKUP_NAME = "mi-entreno-respaldo.json";

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;
    private TextToSpeech tts;
    private boolean ttsReady;
    private long lastBack;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.rgb(10, 10, 11));
        getWindow().setNavigationBarColor(Color.rgb(10, 10, 11));

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(10, 10, 11));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true); // permite consultar Open Food Facts, wger y Gemini desde la app
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* sin navegador */ }
                return true; // los enlaces externos se abren en el navegador
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                return openChooser(params);
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        setContentView(web);

        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS) {
                    int r = tts.setLanguage(new Locale("es", "MX"));
                    if (r < 0) tts.setLanguage(new Locale("es"));
                    ttsReady = true;
                }
            }
        });

        pendingAction = getIntent() != null ? getIntent().getStringExtra(EXTRA_ACTION) : null;
        if (getIntent() != null && "android.intent.action.VIEW_PERMISSION_USAGE".equals(getIntent().getAction())) pendingAction = "health";
        if (saved != null) web.restoreState(saved);
        else web.loadUrl("file:///android_asset/www/index.html");
    }

    private void jsCall(String fn, String arg) {
        if (web != null) web.evaluateJavascript("window." + fn + " && window." + fn + "(" + arg + ")", null);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req != REQ_HEALTH) return;
        int n = 0; for (int r : res) if (r == android.content.pm.PackageManager.PERMISSION_GRANTED) n++;
        jsCall("healthPerm", String.valueOf(n));
    }

    @Override
    protected void onNewIntent(Intent intent) { // botón «+» del widget con la app ya abierta
        super.onNewIntent(intent);
        String a = intent.getStringExtra(EXTRA_ACTION);
        if (a != null && web != null) web.evaluateJavascript("window.widgetAction && window.widgetAction('" + a.replaceAll("[^a-z]", "") + "')", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }

    // ----- Botón atrás: primero navega dentro de la app; en la Base, dos veces para salir -----
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.appBack && window.appBack()) ? 'si' : 'no'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v != null && v.contains("si")) return;
                long now = System.currentTimeMillis();
                if (now - lastBack < 2500) finish();
                else { lastBack = now; Toast.makeText(MainActivity.this, "Pulsa atrás otra vez para salir", Toast.LENGTH_SHORT).show(); }
            }
        });
    }

    // ----- Elegir archivo / tomar foto -----
    private boolean openChooser(WebChromeClient.FileChooserParams params) {
        boolean image = false;
        for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("image")) image = true;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType(image ? "image/*" : "*/*");
        Intent camera = null;
        cameraUri = null;
        if (image && Build.VERSION.SDK_INT >= 29) {
            try {
                ContentValues cv = new ContentValues();
                cv.put("_display_name", "mi-entreno-" + System.currentTimeMillis() + ".jpg");
                cv.put("mime_type", "image/jpeg");
                cv.put("relative_path", "Pictures/MiEntreno");
                cameraUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                camera.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (Exception e) { camera = null; }
        }
        Intent intent;
        if (camera != null && params.isCaptureEnabled()) intent = camera;
        else {
            intent = Intent.createChooser(pick, image ? "Elegir foto" : "Elegir archivo");
            if (camera != null) intent.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
        }
        try { startActivityForResult(intent, REQ_FILE); return true; }
        catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback = null; return false; }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCallback == null) return;
        Uri result = null;
        if (res == RESULT_OK) result = (data != null && data.getData() != null) ? data.getData() : cameraUri;
        if (result == null && cameraUri != null) { try { getContentResolver().delete(cameraUri, null, null); } catch (Exception e) { /* nada */ } }
        fileCallback.onReceiveValue(result != null ? new Uri[]{result} : null);
        fileCallback = null;
    }

    // ----- Archivos -----
    private Uri writeDownload(String name, String mime, String content, Uri existing) {
        if (Build.VERSION.SDK_INT < 29) return null;
        ContentResolver cr = getContentResolver();
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        if (existing != null) {
            try (OutputStream os = cr.openOutputStream(existing, "wt")) { if (os != null) { os.write(bytes); return existing; } }
            catch (Exception e) { /* ya no es nuestro (reinstalación): se crea uno nuevo */ }
        }
        try {
            ContentValues cv = new ContentValues();
            cv.put("_display_name", name);
            cv.put("mime_type", mime);
            cv.put("relative_path", "Download/");
            Uri u = cr.insert(Uri.parse(DOWNLOADS), cv);
            if (u == null) return null;
            try (OutputStream os = cr.openOutputStream(u, "wt")) { if (os != null) os.write(bytes); }
            return u;
        } catch (Exception e) { return null; }
    }

    private static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Métodos que la app web puede llamar como window.AndroidApp.xxx() */
    private class Bridge {
        @JavascriptInterface
        public void backup(String json) {
            try (FileOutputStream f = new FileOutputStream(new File(getFilesDir(), "respaldo.json"))) {
                f.write(json.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) { /* nada */ }
            SharedPreferences p = getSharedPreferences("respaldo", MODE_PRIVATE);
            String old = p.getString("uri", null);
            Uri u = writeDownload(BACKUP_NAME, "application/json", json, old != null ? Uri.parse(old) : null);
            if (u != null) p.edit().putString("uri", u.toString()).apply();
        }

        @JavascriptInterface
        public String readBackup() {
            try (InputStream in = new FileInputStream(new File(getFilesDir(), "respaldo.json"))) { return readAll(in); }
            catch (Exception e) { /* sigue */ }
            String old = getSharedPreferences("respaldo", MODE_PRIVATE).getString("uri", null);
            if (old == null) return null;
            try (InputStream in = getContentResolver().openInputStream(Uri.parse(old))) { return in == null ? null : readAll(in); }
            catch (Exception e) { return null; }
        }

        @JavascriptInterface
        public boolean saveFile(String name, String content) {
            return writeDownload(name, "application/json", content, null) != null;
        }

        @JavascriptInterface
        public boolean speak(String text) {
            if (!ttsReady) return false;
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "mi-entreno");
            return true;
        }

        @JavascriptInterface
        public void setVoice(float rate, float pitch) { // velocidad y tono: 1 = normal
            if (tts != null) { tts.setSpeechRate(rate); tts.setPitch(pitch); }
        }

        @JavascriptInterface
        public void stopSpeaking() { if (ttsReady) tts.stop(); }

        @JavascriptInterface
        public void widget(String json) { // resumen del día para el widget de la pantalla de inicio
            getSharedPreferences(ResumenWidget.PREFS, MODE_PRIVATE).edit().putString(ResumenWidget.KEY, json).apply();
            try { ResumenWidget.refresh(MainActivity.this); } catch (Exception e) { /* sin widget */ }
        }

        // ----- Health Connect (Fitbit / Pixel Watch) -----
        @JavascriptInterface
        public boolean healthAvailable() { return HealthSync.available(MainActivity.this); }

        @JavascriptInterface
        public int healthGranted() {
            int n = 0;
            for (String p : HealthSync.PERMS) if (checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED) n++;
            return n;
        }

        @JavascriptInterface
        public void healthConnect() {
            runOnUiThread(new Runnable() { public void run() {
                try { requestPermissions(HealthSync.PERMS, REQ_HEALTH); } catch (Exception e) { jsCall("healthPerm", "-1"); }
            } });
        }

        @JavascriptInterface
        public void healthSettings() {
            runOnUiThread(new Runnable() { public void run() {
                try { startActivity(new Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS").putExtra("android.intent.extra.PACKAGE_NAME", getPackageName())); }
                catch (Exception e) { try { startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")); } catch (Exception e2) { /* nada */ } }
            } });
        }

        @JavascriptInterface
        public void healthSync(final int days) { healthSync2(days, ""); }

        @JavascriptInterface
        public void healthSync2(final int days, final String stepsSrc) {
            new Thread(new Runnable() { public void run() {
                final String json = HealthSync.read(MainActivity.this, Math.max(1, Math.min(30, days)), stepsSrc == null ? "" : stepsSrc);
                runOnUiThread(new Runnable() { public void run() { jsCall("healthResult", org.json.JSONObject.quote(json)); } });
            } }).start();
        }

        @JavascriptInterface
        public String pendingAction() { String a = pendingAction; pendingAction = null; return a; }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return ""; }
        }
    }
}
