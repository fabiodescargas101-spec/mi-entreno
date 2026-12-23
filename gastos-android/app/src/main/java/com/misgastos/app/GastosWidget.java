package com.misgastos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;

/** Widget: lo que queda en efectivo, débito y crédito, y un aviso cuando un límite se acaba. */
public class GastosWidget extends AppWidgetProvider {
    private static final int[] NAMES = {R.id.name0, R.id.name1, R.id.name2};
    private static final int[] TEXTS = {R.id.text0, R.id.text1, R.id.text2};
    // El color de una barra no se puede cambiar en todas las versiones: hay una normal y una roja por fila
    private static final int[] BARS = {R.id.bar0, R.id.bar1, R.id.bar2};
    private static final int[] BAD_BARS = {R.id.bad0, R.id.bad1, R.id.bad2};

    static void save(Context c, String json) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("data", json).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, GastosWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, views(c, json, LocalDate.now()));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, views(c, c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("data", null), LocalDate.now()));
    }

    static RemoteViews views(Context c, String json, LocalDate today) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setOnClickPendingIntent(R.id.root, open(c, false));
        v.setOnClickPendingIntent(R.id.add, open(c, true));
        String level = "ok", alert = "Abre la app para empezar", total = "Mis Gastos";
        try {
            if (json != null) {
                JSONObject d = new JSONObject(json);
                // Si el periodo terminó y la app no se ha abierto, los límites empiezan de cero
                boolean fresh = today.isAfter(LocalDate.parse(d.getString("end")));
                level = fresh ? "ok" : d.getString("level");
                alert = fresh ? "Nuevo periodo: límites renovados" : d.getString("alert");
                total = "Gastado: " + d.getString(fresh ? "zero" : "total");
                JSONArray items = d.getJSONArray("items");
                for (int i = 0; i < NAMES.length; i++) {
                    JSONObject m = items.getJSONObject(i);
                    String l = m.getString("level");
                    int pct = fresh ? 0 : m.getInt("pct");
                    boolean bad = !fresh && (l.equals("over") || l.equals("full")), none = l.equals("none");
                    v.setTextViewText(NAMES[i], m.getString("name"));
                    v.setTextViewText(TEXTS[i], m.getString(fresh ? "reset" : "text"));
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

    private static PendingIntent open(Context c, boolean isNew) {
        Intent i = new Intent(c, MainActivity.class).putExtra(MainActivity.EXTRA_NEW, isNew).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, isNew ? 1 : 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
