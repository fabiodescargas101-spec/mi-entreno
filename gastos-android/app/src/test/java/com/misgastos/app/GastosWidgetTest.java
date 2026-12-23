package com.misgastos.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.app.job.JobScheduler;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, qualifiers = "xhdpi")
public class GastosWidgetTest {
    private static final String OVER = "{\"end\":\"2026-12-31\",\"total\":\"$11,620.50\",\"zero\":\"$0\",\"level\":\"over\",\"alert\":\"Crédito: te pasaste $300 · 1 aviso más\",\"privAlert\":\"Crédito: límite excedido · 1 aviso más\",\"privTotal\":\"Usado: 73 %\",\"items\":["
            + "{\"name\":\"Efectivo\",\"level\":\"ok\",\"pct\":71,\"text\":\"Quedan $880\",\"priv\":\"71 %\",\"reset\":\"Quedan $3,000\"},"
            + "{\"name\":\"Débito\",\"level\":\"none\",\"pct\":0,\"text\":\"$4,200.50\",\"priv\":\"Sin límite\",\"reset\":\"$0\"},"
            + "{\"name\":\"Crédito\",\"level\":\"over\",\"pct\":100,\"text\":\"-$300\",\"priv\":\"106 %\",\"reset\":\"Quedan $5,000\"}]}";

    private View show(String name, String json, String day, boolean money) throws Exception {
        Context c = RuntimeEnvironment.getApplication();
        FrameLayout parent = new FrameLayout(c);
        View v = GastosWidget.views(c, json, LocalDate.parse(day), money).apply(c, parent);
        int w = 560, h = 400;
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, w, h);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        File dir = new File("build/widget");
        dir.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
        View alert = v.findViewById(R.id.alert);
        assertTrue("el aviso debe caber en el widget", alert.getBottom() <= h);
        return v;
    }

    private static String text(View v, int id) { return ((TextView) v.findViewById(id)).getText().toString(); }

    @Test
    public void avisaCuandoSeExcede() throws Exception {
        View v = show("excedido", OVER, "2026-12-23", true);
        assertEquals("⚠ Crédito: te pasaste $300 · 1 aviso más", text(v, R.id.alert));
        assertEquals("-$300", text(v, R.id.text2));
        assertEquals(View.VISIBLE, v.findViewById(R.id.bad2).getVisibility());
        assertEquals(View.GONE, v.findViewById(R.id.bar1).getVisibility());
    }

    @Test
    public void sinPinNoMuestraDinero() throws Exception {
        for (String day : new String[]{"2026-12-23", "2027-01-01"}) {
            View v = show("privado-" + day, OVER, day, false);
            for (int id : new int[]{R.id.total, R.id.alert, R.id.text0, R.id.text1, R.id.text2})
                assertFalse(text(v, id), text(v, id).contains("$"));
        }
        assertEquals("106 %", text(show("privado", OVER, "2026-12-23", false), R.id.text2));
    }

    @Test
    public void losMontosSeOcultanAlMinuto() {
        Context c = RuntimeEnvironment.getApplication();
        assertFalse(GastosWidget.revealed(c));
        GastosWidget.reveal(c);
        assertTrue(GastosWidget.revealed(c));
        assertEquals(1, c.getSystemService(JobScheduler.class).getAllPendingJobs().size());
        new GastosWidget().onReceive(c, new Intent(GastosWidget.HIDE));
        assertFalse(GastosWidget.revealed(c));
        c.getSharedPreferences("widget", 0).edit().putLong("until", System.currentTimeMillis() - 1).apply();
        assertFalse(GastosWidget.revealed(c));
    }

    @Test
    public void seReiniciaAlTerminarElPeriodo() throws Exception {
        View v = show("nuevo", OVER, "2027-01-01", true);
        assertEquals("Nuevo periodo: límites renovados", text(v, R.id.alert));
        assertEquals("Quedan $5,000", text(v, R.id.text2));
        assertEquals("$0", text(v, R.id.total));
    }

    @Test
    @Config(qualifiers = "+night")
    public void porAcabarseDeNoche() throws Exception {
        show("noche", OVER.replace("\"over\"", "\"warn\""), "2026-12-23", false);
    }

    @Test
    public void sinDatosODatosDanados() throws Exception {
        assertEquals("Abre la app para empezar", text(show("vacio", null, "2026-12-23", false), R.id.alert));
        assertEquals("Abre la app para actualizar", text(show("danado", "{", "2026-12-23", false), R.id.alert));
    }
}
