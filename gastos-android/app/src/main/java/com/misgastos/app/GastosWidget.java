package com.misgastos.app;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;

/**
 * Widget: uso de los límites de efectivo, débito y crédito, y un aviso cuando se acaban.
 * Solo muestra porcentajes; los montos aparecen durante un minuto después de poner el PIN en la app.
 */
public class GastosWidget extends AppWidgetProvider {
    private static final int[] NAMES = {R.id.name0, R.id.name1, R.id.name2};
    private static final int[] TEXTS = {R.id.text0, R.id.text1, R.id.text2};
    // El color de una barra no se puede cambiar en todas las versiones: hay una normal y una roja por fila
    private static final int[] BARS = {R.id.bar0, R.id.bar1, R.id.bar2};
    private static final int[] BAD_BARS = {R.id.bad0, R.id.bad1, R.id.bad2};

    static final String HIDE = "com.misgastos.app.OCULTAR";
    static final long SHOW_MS = 60_000;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static void save(Context c, String json) {
        prefs(c).edit().putString("data", json).apply();
        refresh(c);
    }

    static void reveal(Context c) {
        prefs(c).edit().putLong("until", System.currentTimeMillis() + SHOW_MS).apply();
        refresh(c);
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(c, OcultarMontos.class))
                .setMinimumLatency(SHOW_MS).setOverrideDeadline(SHOW_MS + 5_000).build());
    }

    static void hide(Context c) {
        prefs(c).edit().remove("until").apply();
        refresh(c);
    }

    static boolean revealed(Context c) {
        long left = prefs(c).getLong("until", 0) - System.currentTimeMillis();
        return left > 0 && left <= SHOW_MS;
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (HIDE.equals(i.getAction())) hide(c);
        else super.onReceive(c, i);
    }

    private static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, GastosWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, current(c));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, current(c));
    }

    private static RemoteViews current(Context c) {
        return views(c, prefs(c).getString("data", null), LocalDate.now(), revealed(c));
    }

    static RemoteViews views(Context c, String json, LocalDate today, boolean money) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setOnClickPendingIntent(R.id.root, open(c, 0, null));
        v.setOnClickPendingIntent(R.id.add, open(c, 1, "nuevo"));
        v.setOnClickPendingIntent(R.id.eye, !money ? open(c, 2, "ver")
                : PendingIntent.getBroadcast(c, 3, new Intent(c, GastosWidget.class).setAction(HIDE), PendingIntent.FLAG_IMMUTABLE));
        v.setImageViewResource(R.id.eye, money ? R.drawable.eye_off : R.drawable.eye);
        v.setContentDescription(R.id.eye, money ? "Ocultar montos" : "Ver montos con PIN");
        String level = "ok", alert = "Abre la app para empezar", total = "Mis Gastos";
        try {
            if (json != null) {
                JSONObject d = new JSONObject(json);
                // Si el periodo terminó y la app no se ha abierto, los límites empiezan de cero
                boolean fresh = today.isAfter(LocalDate.parse(d.getString("end")));
                level = fresh ? "ok" : d.getString("level");
                alert = fresh ? "Nuevo periodo: límites renovados" : d.getString(money ? "alert" : "privAlert");
                total = money ? d.getString(fresh ? "zero" : "total") : fresh ? "Usado: 0 %" : d.getString("privTotal");
                JSONArray items = d.getJSONArray("items");
                for (int i = 0; i < NAMES.length; i++) {
                    JSONObject m = items.getJSONObject(i);
                    String l = m.getString("level");
                    int pct = fresh ? 0 : m.getInt("pct");
                    boolean bad = !fresh && (l.equals("over") || l.equals("full")), none = l.equals("none");
                    v.setTextViewText(NAMES[i], m.getString("name"));
                    v.setTextViewText(TEXTS[i], money ? m.getString(fresh ? "reset" : "text") : fresh && !none ? "0 %" : m.getString("priv"));
                    v.setTextColor(TEXTS[i], c.getColor(bad ? R.color.bad : !fresh && l.equals("warn") ? R.color.warn : R.color.ink));
                    v.setProgressBar(BARS[i], 100, pct, false);
                    v.setProgressBar(BAD_BARS[i], 100, pct, false);
                    v.setViewVisibility(BARS[i], bad || none ? View.GONE : View.VISIBLE);
                    v.setViewVisibility(BAD_BARS[i], bad ? View.VISIBLE : View.GONE);
                }
            }
        } catch (JSONException | java.time.DateTimeException e) {
            level = "ok";
            alert = "Abre la app para actualizar";
        }
        boolean over = level.equals("over"), warn = level.equals("warn");
        v.setTextViewText(R.id.total, total);
        v.setTextViewText(R.id.alert, (over || warn ? "⚠ " : "") + alert);
        v.setTextColor(R.id.alert, c.getColor(over ? R.color.on_bad : warn ? R.color.on_warn : R.color.muted));
        v.setInt(R.id.alert, "setBackgroundResource", over ? R.drawable.alert_over : warn ? R.drawable.alert_warn : android.R.color.transparent);
        return v;
    }

    private static PendingIntent open(Context c, int code, String go) {
        Intent i = new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_GO, go).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
