package com.fabio.mientreno;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Widget de pantalla de inicio: calorías gastadas y comidas de hoy, desglose y últimos 7 días.
 *  La app le manda un resumen (JSON) cada vez que guardas algo; si cambia el día sin abrir la app,
 *  muestra tu gasto base estimado y los días anteriores. */
public class ResumenWidget extends AppWidgetProvider {
    static final String PREFS = "widget", KEY = "resumen";
    static final int C_BASAL = Color.rgb(160, 134, 112), C_DIA = Color.rgb(251, 191, 36), C_ENT = Color.rgb(45, 212, 191),
            C_IN = Color.rgb(96, 165, 250), C_OVER = Color.rgb(248, 113, 113), C_TRACK = Color.argb(60, 255, 255, 255);

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, ResumenWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = build(ctx);
        for (int id : ids) mgr.updateAppWidget(id, v);
    }

    private static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }
    private static String n(long v) { return String.format(Locale.US, "%,d", v); }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_resumen);
        JSONObject j;
        try { j = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "{}")); } catch (Exception e) { j = new JSONObject(); }
        String t = today();
        boolean fresh = t.equals(j.optString("date"));
        long bmr = fresh ? j.optLong("bmr") : j.optLong("baseBmr");
        long out = fresh ? j.optLong("out") : j.optLong("base");
        long neat = fresh ? j.optLong("neat") : Math.max(0, out - bmr);
        long ex = fresh ? j.optLong("ex") : 0, eaten = fresh ? j.optLong("eaten") : 0, target = j.optLong("target");
        long min = fresh ? j.optLong("min") : 0, pts = fresh ? j.optLong("pts") : 0;
        long water = fresh ? j.optLong("water") : 0, waterGoal = j.optLong("waterGoal", 2000);

        String name = j.optString("name", "");
        v.setTextViewText(R.id.w_title, name.isEmpty() ? "Calorías de hoy" : "Calorías de hoy · " + name);
        v.setTextViewText(R.id.w_out, n(out) + " kcal");
        v.setTextViewText(R.id.w_outsub, out == 0 ? "completa tu perfil en la app" : fresh ? "estimado" : "estimado · abre la app para actualizar");
        v.setTextViewText(R.id.w_in, n(eaten) + " kcal");
        if (target > 0) {
            long left = target - eaten;
            v.setTextViewText(R.id.w_insub, left >= 0 ? "meta " + n(target) + " · quedan " + n(left) : "meta " + n(target) + " · +" + n(-left));
        } else v.setTextViewText(R.id.w_insub, "sin meta");

        long tot = Math.max(1, bmr + neat + ex);
        v.setImageViewBitmap(R.id.w_outbar, stacked(new long[]{bmr, neat, ex}, new int[]{C_BASAL, C_DIA, C_ENT}, tot));
        v.setImageViewBitmap(R.id.w_inbar, progress(target > 0 ? (float) eaten / target : 0, eaten > target && target > 0 ? C_OVER : C_IN));

        SpannableStringBuilder lg = new SpannableStringBuilder();
        dot(lg, C_BASAL, "Basal " + n(bmr) + "   ");
        dot(lg, C_DIA, "Día a día " + n(neat) + "   ");
        dot(lg, C_ENT, "Entrenos " + n(ex));
        v.setTextViewText(R.id.w_legend, lg);

        StringBuilder line = new StringBuilder();
        line.append(min).append(" min de ejercicio · +").append(pts).append(" puntos cardio");
        if (waterGoal > 0) line.append(" · 💧 ").append(String.format(Locale.US, "%.1f", water / 1000f)).append("/").append(String.format(Locale.US, "%.1f", waterGoal / 1000f)).append(" L");
        String w = j.optString("weight", "");
        if (!w.isEmpty()) line.append("\n").append(w);
        v.setTextViewText(R.id.w_line, line.toString());

        v.setImageViewBitmap(R.id.w_chart, chart(j, t, fresh, out));

        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent add = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(MainActivity.EXTRA_ACTION, "log");
        v.setOnClickPendingIntent(R.id.w_plus, PendingIntent.getActivity(ctx, 2, add, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static void dot(SpannableStringBuilder b, int color, String text) {
        int s = b.length(); b.append("■ ");
        b.setSpan(new ForegroundColorSpan(color), s, s + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        b.append(text);
    }

    private static Bitmap stacked(long[] vals, int[] colors, long total) {
        int W = 600, H = 24; Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(bm);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(C_TRACK);
        c.drawRoundRect(new RectF(0, 0, W, H), H / 2f, H / 2f, p);
        float x = 0;
        for (int i = 0; i < vals.length; i++) {
            float w = W * (float) vals[i] / total; if (w <= 0) continue;
            p.setColor(colors[i]); c.drawRect(x, 0, Math.min(W, x + w), H, p); x += w;
        }
        clip(bm, H); return bm;
    }

    private static Bitmap progress(float f, int color) {
        int W = 600, H = 24; Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(bm);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setColor(C_TRACK);
        c.drawRoundRect(new RectF(0, 0, W, H), H / 2f, H / 2f, p);
        float w = W * Math.max(0, Math.min(1, f));
        if (w > 0) { p.setColor(color); c.drawRoundRect(new RectF(0, 0, Math.max(H, w), H), H / 2f, H / 2f, p); }
        return bm;
    }

    private static void clip(Bitmap bm, int h) { // esquinas redondeadas para la barra apilada
        Bitmap mask = Bitmap.createBitmap(bm.getWidth(), h, Bitmap.Config.ARGB_8888);
        Canvas mc = new Canvas(mask); Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        mc.drawRoundRect(new RectF(0, 0, bm.getWidth(), h), h / 2f, h / 2f, p);
        Canvas c = new Canvas(bm); Paint pm = new Paint(Paint.ANTI_ALIAS_FLAG);
        pm.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_IN));
        c.drawBitmap(mask, 0, 0, pm);
    }

    /** Barras de los últimos 7 días: gastadas (amarillo) y comidas (azul). */
    private static Bitmap chart(JSONObject j, String today, boolean fresh, long outToday) {
        int W = 900, H = 260, top = 44, base = H - 56;
        Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(bm);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Map<String, long[]> m = new HashMap<String, long[]>();
        JSONArray days = j.optJSONArray("days");
        if (days != null) for (int i = 0; i < days.length(); i++) {
            JSONObject d = days.optJSONObject(i); if (d == null) continue;
            m.put(d.optString("d"), new long[]{d.optLong("out"), d.optLong("eaten")});
        }
        if (!fresh) m.put(today, new long[]{outToday, 0});
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String[] letters = {"D", "L", "M", "M", "J", "V", "S"};
        long max = 1;
        Calendar cal = Calendar.getInstance(); cal.add(Calendar.DAY_OF_YEAR, -6);
        String[] keys = new String[7]; int[] dow = new int[7];
        for (int i = 0; i < 7; i++) { keys[i] = f.format(cal.getTime()); dow[i] = cal.get(Calendar.DAY_OF_WEEK) - 1; cal.add(Calendar.DAY_OF_YEAR, 1);
            long[] x = m.get(keys[i]); if (x != null) max = Math.max(max, Math.max(x[0], x[1])); }
        p.setColor(Color.rgb(184, 194, 217)); p.setTextSize(30);
        c.drawText("Últimos 7 días", 0, 30, p);
        p.setColor(C_DIA); c.drawCircle(W - 330, 20, 9, p); p.setColor(Color.rgb(184, 194, 217)); c.drawText("Gastadas", W - 312, 30, p);
        p.setColor(C_IN); c.drawCircle(W - 150, 20, 9, p); p.setColor(Color.rgb(184, 194, 217)); c.drawText("Comidas", W - 132, 30, p);
        float col = W / 7f, bw = Math.min(26, col / 4f);
        p.setTextAlign(Paint.Align.CENTER);
        for (int i = 0; i < 7; i++) {
            float cx = col * i + col / 2; long[] x = m.get(keys[i]); boolean isToday = i == 6;
            if (x != null && (x[0] > 0 || x[1] > 0)) {
                float h1 = (base - top) * (float) x[0] / max, h2 = (base - top) * (float) x[1] / max;
                p.setColor(C_DIA); c.drawRoundRect(new RectF(cx - bw - 3, base - Math.max(6, h1), cx - 3, base), 8, 8, p);
                p.setColor(C_IN); if (x[1] > 0) c.drawRoundRect(new RectF(cx + 3, base - Math.max(6, h2), cx + bw + 3, base), 8, 8, p);
            } else { p.setColor(Color.argb(70, 255, 255, 255)); c.drawCircle(cx, base - 12, 12, p); }
            p.setColor(isToday ? Color.WHITE : Color.rgb(138, 148, 173)); p.setTextSize(30); p.setFakeBoldText(isToday);
            c.drawText(letters[dow[i]], cx, H - 14, p);
            if (isToday) { p.setColor(C_ENT); c.drawRect(cx - 18, H - 6, cx + 18, H - 2, p); }
        }
        return bm;
    }
}
