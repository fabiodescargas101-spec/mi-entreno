package com.misgastos.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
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
    private static final String OVER = "{\"end\":\"2026-12-31\",\"total\":\"$11,620.50\",\"zero\":\"$0\",\"level\":\"over\",\"alert\":\"Crédito: te pasaste $300 · 1 aviso más\",\"items\":["
            + "{\"name\":\"Efectivo\",\"level\":\"ok\",\"pct\":71,\"text\":\"Quedan $880\",\"reset\":\"Quedan $3,000\"},"
            + "{\"name\":\"Débito\",\"level\":\"none\",\"pct\":0,\"text\":\"$4,200.50\",\"reset\":\"$0\"},"
            + "{\"name\":\"Crédito\",\"level\":\"over\",\"pct\":100,\"text\":\"-$300\",\"reset\":\"Quedan $5,000\"}]}";

    private View show(String name, String json, String day) throws Exception {
        Context c = RuntimeEnvironment.getApplication();
        FrameLayout parent = new FrameLayout(c);
        View v = GastosWidget.views(c, json, LocalDate.parse(day)).apply(c, parent);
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
        View v = show("excedido", OVER, "2026-12-23");
        assertEquals("⚠ Crédito: te pasaste $300 · 1 aviso más", text(v, R.id.alert));
        assertEquals("-$300", text(v, R.id.text2));
        assertEquals(View.VISIBLE, v.findViewById(R.id.bad2).getVisibility());
        assertEquals(View.GONE, v.findViewById(R.id.bar1).getVisibility());
    }

    @Test
    public void seReiniciaAlTerminarElPeriodo() throws Exception {
        View v = show("nuevo", OVER, "2027-01-01");
        assertEquals("Nuevo periodo: límites renovados", text(v, R.id.alert));
        assertEquals("Quedan $5,000", text(v, R.id.text2));
        assertEquals("Gastado: $0", text(v, R.id.total));
    }

    @Test
    @Config(qualifiers = "+night")
    public void porAcabarseDeNoche() throws Exception {
        show("noche", OVER.replace("\"over\"", "\"warn\""), "2026-12-23");
    }

    @Test
    public void sinDatosODatosDanados() throws Exception {
        assertEquals("Abre la app para empezar", text(show("vacio", null, "2026-12-23"), R.id.alert));
        assertEquals("Abre la app para actualizar", text(show("danado", "{", "2026-12-23"), R.id.alert));
    }
}
