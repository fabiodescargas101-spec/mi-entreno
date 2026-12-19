package com.fabio.mientreno;

import android.content.Context;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Lee Health Connect (Android 14 o más reciente), donde la app Fitbit / Pixel Watch comparte pasos, sueño,
 *  entrenamientos, calorías y peso. Usa la API del sistema por reflexión (la app se compila con un SDK antiguo). */
public class HealthSync {
    static final String P = "android.health.connect.";
    static final String[] PERMS = {
        "android.permission.health.READ_STEPS", "android.permission.health.READ_SLEEP", "android.permission.health.READ_EXERCISE",
        "android.permission.health.READ_ACTIVE_CALORIES_BURNED", "android.permission.health.READ_DISTANCE", "android.permission.health.READ_WEIGHT",
        "android.permission.health.READ_HEART_RATE",
    };
    private static final Executor EX = Executors.newSingleThreadExecutor();

    static boolean available(Context ctx) {
        if (Build.VERSION.SDK_INT < 34) return false;
        try { return manager(ctx) != null; } catch (Throwable t) { return false; }
    }

    static Object manager(Context ctx) throws Exception { return ctx.getSystemService(Class.forName(P + "HealthConnectManager")); }

    // ---------- reflexión ----------
    private static Class<?> cls(String n) throws Exception { return Class.forName(n); }
    private static Object call(Object o, String name, Object... args) throws Exception {
        Class<?> c = o.getClass();
        for (Method m : c.getMethods()) { // primero la API pública
            if (m.getName().equals(name) && m.getParameterTypes().length == args.length && compatible(m.getParameterTypes(), args)) return m.invoke(o, args);
        }
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            for (Method m : k.getDeclaredMethods()) {
                if (!m.getName().equals(name) || m.getParameterTypes().length != args.length) continue;
                if (!compatible(m.getParameterTypes(), args)) continue;
                if (!Modifier.isPublic(m.getModifiers())) continue;
                m.setAccessible(true);
                return m.invoke(o, args);
            }
        }
        throw new NoSuchMethodException(c.getName() + "." + name);
    }
    private static boolean compatible(Class<?>[] types, Object[] args) {
        for (int i = 0; i < types.length; i++) {
            if (args[i] == null) continue;
            Class<?> t = types[i];
            if (t.isPrimitive()) { if (t == int.class && !(args[i] instanceof Integer)) return false; if (t == long.class && !(args[i] instanceof Long)) return false; continue; }
            if (!t.isInstance(args[i])) return false;
        }
        return true;
    }
    private static Object field(String cls, String f) throws Exception { return cls(cls).getField(f).get(null); }
    private static Object newObj(String cls, Object... args) throws Exception {
        for (java.lang.reflect.Constructor<?> k : cls(cls).getConstructors())
            if (k.getParameterTypes().length == args.length && compatible(k.getParameterTypes(), args)) return k.newInstance(args);
        throw new NoSuchMethodException("new " + cls);
    }

    /** Llama a un método asíncrono de HealthConnectManager (último argumento: OutcomeReceiver) y espera el resultado. */
    private static Object await(Object hcm, String method, Object... head) throws Exception {
        final AtomicReference<Object> res = new AtomicReference<Object>();
        final AtomicReference<Throwable> err = new AtomicReference<Throwable>();
        final CountDownLatch latch = new CountDownLatch(1);
        Class<?> or = cls("android.os.OutcomeReceiver");
        Object receiver = Proxy.newProxyInstance(or.getClassLoader(), new Class<?>[]{or}, new InvocationHandler() {
            @Override
            public Object invoke(Object proxy, Method m, Object[] a) {
                if ("onResult".equals(m.getName())) { res.set(a[0]); latch.countDown(); }
                else if ("onError".equals(m.getName())) { err.set((Throwable) a[0]); latch.countDown(); }
                else if ("hashCode".equals(m.getName())) return System.identityHashCode(proxy);
                else if ("equals".equals(m.getName())) return proxy == a[0];
                else if ("toString".equals(m.getName())) return "HealthReceiver";
                return null;
            }
        });
        Object[] args = new Object[head.length + 2];
        System.arraycopy(head, 0, args, 0, head.length);
        args[head.length] = EX; args[head.length + 1] = receiver;
        call(hcm, method, args);
        if (!latch.await(30, TimeUnit.SECONDS)) throw new Exception("Health Connect no respondió");
        if (err.get() != null) throw new Exception(err.get().getMessage() != null ? err.get().getMessage() : err.get().toString());
        return res.get();
    }

    private static Object instantFilter(Instant a, Instant b) throws Exception {
        Object bld = newObj(P + "TimeInstantRangeFilter$Builder");
        call(bld, "setStartTime", a); call(bld, "setEndTime", b);
        return call(bld, "build");
    }

    private static List<?> readAll(Object hcm, String type, Instant a, Instant b) throws Exception {
        List<Object> out = new ArrayList<Object>();
        Object filter = instantFilter(a, b);
        Object bld = newObj(P + "ReadRecordsRequestUsingFilters$Builder", cls(P + "datatypes." + type));
        call(bld, "setTimeRangeFilter", filter);
        call(bld, "setPageSize", 1000);
        Object req = call(bld, "build");
        Object resp = await(hcm, "readRecords", req);
        out.addAll((List<?>) call(resp, "getRecords"));
        return out;
    }

    private static String day(Instant t, ZoneId z) { return t.atZone(z).toLocalDate().toString(); }

    /** Devuelve un JSON con días (pasos, calorías activas, distancia, sueño), entrenamientos y pesos. */
    static String read(Context ctx, int days) { return read(ctx, days, ""); }

    static String read(Context ctx, int days, String stepsSrc) {
        JSONObject out = new JSONObject();
        try {
            Object hcm = manager(ctx);
            ZoneId z = ZoneId.systemDefault();
            LocalDate start = LocalDate.now().minusDays(days - 1);
            Instant a = start.atStartOfDay(z).toInstant(), b = Instant.now();
            Map<String, JSONObject> dmap = new HashMap<String, JSONObject>();
            List<String> errors = new ArrayList<String>();

            // Pasos, calorías activas y distancia por día (Health Connect quita duplicados entre fuentes)
            try {
                Object lb = newObj(P + "LocalTimeRangeFilter$Builder");
                call(lb, "setStartTime", start.atStartOfDay()); call(lb, "setEndTime", LocalDateTime.now());
                Object lf = call(lb, "build");
                Object steps = field(P + "datatypes.StepsRecord", "STEPS_COUNT_TOTAL");
                Object kcal = field(P + "datatypes.ActiveCaloriesBurnedRecord", "ACTIVE_CALORIES_TOTAL");
                Object dist = field(P + "datatypes.DistanceRecord", "DISTANCE_TOTAL");
                Object rb = newObj(P + "AggregateRecordsRequest$Builder", lf);
                call(rb, "addAggregationType", steps); call(rb, "addAggregationType", kcal); call(rb, "addAggregationType", dist);
                List<?> groups = (List<?>) await(hcm, "aggregateGroupByPeriod", call(rb, "build"), Period.ofDays(1));
                for (Object g : groups) {
                    String d = ((LocalDateTime) call(g, "getStartTime")).toLocalDate().toString();
                    JSONObject o = dmap.containsKey(d) ? dmap.get(d) : new JSONObject(); dmap.put(d, o);
                    Object s = call(g, "get", steps); if (s != null) o.put("steps", ((Number) s).longValue());
                    Object k = call(g, "get", kcal); if (k != null) o.put("activeKcal", Math.round(((Number) call(k, "getInCalories")).doubleValue() / 1000.0));
                    Object m = call(g, "get", dist); if (m != null) o.put("km", Math.round(((Number) call(m, "getInMeters")).doubleValue() / 10.0) / 100.0);
                }
            } catch (Throwable t) { errors.add("pasos: " + msg(t)); }

            // Pasos y distancia solo de la app elegida (p. ej. el Pixel Watch), si la elegiste
            if (stepsSrc != null && !stepsSrc.isEmpty()) try {
                Object lb = newObj(P + "LocalTimeRangeFilter$Builder");
                call(lb, "setStartTime", start.atStartOfDay()); call(lb, "setEndTime", LocalDateTime.now());
                Object steps = field(P + "datatypes.StepsRecord", "STEPS_COUNT_TOTAL"), dist = field(P + "datatypes.DistanceRecord", "DISTANCE_TOTAL");
                Object rb = newObj(P + "AggregateRecordsRequest$Builder", call(lb, "build"));
                call(rb, "addAggregationType", steps); call(rb, "addAggregationType", dist);
                Object ob = newObj(P + "datatypes.DataOrigin$Builder"); call(ob, "setPackageName", stepsSrc);
                call(rb, "addDataOriginsFilter", call(ob, "build"));
                List<?> groups = (List<?>) await(hcm, "aggregateGroupByPeriod", call(rb, "build"), Period.ofDays(1));
                for (Object g : groups) {
                    String d = ((LocalDateTime) call(g, "getStartTime")).toLocalDate().toString();
                    JSONObject o = dmap.containsKey(d) ? dmap.get(d) : new JSONObject(); dmap.put(d, o);
                    o.remove("steps"); o.remove("km");
                    Object st = call(g, "get", steps); if (st != null) o.put("steps", ((Number) st).longValue());
                    Object m = call(g, "get", dist); if (m != null) o.put("km", Math.round(((Number) call(m, "getInMeters")).doubleValue() / 10.0) / 100.0);
                }
            } catch (Throwable t) { errors.add("pasos de la fuente elegida: " + msg(t)); }

            // Apps que escriben pasos (para elegir de cuál tomarlos)
            JSONArray stepSrcs = new JSONArray();
            try {
                java.util.Set<String> seen = new java.util.LinkedHashSet<String>();
                for (Object r : readAll(hcm, "StepsRecord", b.minusSeconds(86400L * 2), b)) seen.add(origin(r));
                for (String x : seen) if (!x.isEmpty()) stepSrcs.put(x);
            } catch (Throwable t) { /* nada */ }

            // Sueño: une sesiones que se traslapan y lo asigna al día en que despiertas
            try {
                List<?> sl = readAll(hcm, "SleepSessionRecord", a.minusSeconds(86400), b);
                List<long[]> iv = new ArrayList<long[]>();
                for (Object r : sl) iv.add(new long[]{((Instant) call(r, "getStartTime")).toEpochMilli(), ((Instant) call(r, "getEndTime")).toEpochMilli()});
                Collections.sort(iv, new Comparator<long[]>() { public int compare(long[] x, long[] y) { return Long.compare(x[0], y[0]); } });
                List<long[]> merged = new ArrayList<long[]>();
                for (long[] x : iv) { if (!merged.isEmpty() && x[0] <= merged.get(merged.size() - 1)[1]) { long[] l = merged.get(merged.size() - 1); l[1] = Math.max(l[1], x[1]); } else merged.add(new long[]{x[0], x[1]}); }
                for (long[] x : merged) {
                    String d = day(Instant.ofEpochMilli(x[1]), z);
                    JSONObject o = dmap.containsKey(d) ? dmap.get(d) : new JSONObject(); dmap.put(d, o);
                    o.put("sleepMin", o.optLong("sleepMin") + (x[1] - x[0]) / 60000);
                }
            } catch (Throwable t) { errors.add("sueño: " + msg(t)); }

            // Entrenamientos, con calorías, distancia y pulso del intervalo
            JSONArray ses = new JSONArray();
            try {
                List<?> ex = readAll(hcm, "ExerciseSessionRecord", a, b);
                Map<Integer, String> names = typeNames();
                for (Object r : ex) {
                    Instant s0 = (Instant) call(r, "getStartTime"), s1 = (Instant) call(r, "getEndTime");
                    List<?> cal = new ArrayList<Object>(), dis = new ArrayList<Object>(), hr = new ArrayList<Object>();
                    try { cal = readAll(hcm, "ActiveCaloriesBurnedRecord", s0, s1); } catch (Throwable t) { /* sin datos */ }
                    try { dis = readAll(hcm, "DistanceRecord", s0, s1); } catch (Throwable t) { /* sin datos */ }
                    try { hr = readAll(hcm, "HeartRateRecord", s0, s1); } catch (Throwable t) { /* sin permiso de pulso */ }
                    JSONObject o = new JSONObject();
                    o.put("id", String.valueOf(call(call(r, "getMetadata"), "getId")));
                    String src = origin(r); o.put("src", src);
                    o.put("start", s0.toString()); o.put("end", s1.toString());
                    int type = ((Number) call(r, "getExerciseType")).intValue();
                    o.put("type", names.containsKey(type) ? names.get(type) : String.valueOf(type));
                    Object title = call(r, "getTitle"); if (title != null) o.put("title", title.toString());
                    // Una misma app puede guardar dos series a la vez (la del entreno y la de todo el día):
                    // en cada tramo de tiempo se toma la serie mayor, no la suma.
                    List<double[]> ci = new ArrayList<double[]>(), di = new ArrayList<double[]>();
                    for (Object c : cal) if (src.equals(origin(c))) ci.add(span(c, ((Number) call(call(c, "getEnergy"), "getInCalories")).doubleValue() / 1000.0));
                    for (Object d : dis) if (src.equals(origin(d))) di.add(span(d, ((Number) call(call(d, "getDistance"), "getInMeters")).doubleValue()));
                    double kc = maxSum(ci, s0, s1), m = maxSum(di, s0, s1);
                    if (kc > 0) o.put("kcal", Math.round(kc));
                    if (m > 0) o.put("km", Math.round(m / 10.0) / 100.0);
                    long sum = 0, n = 0, max = 0;
                    for (Object h : hr) if (src.equals(origin(h))) for (Object smp : (List<?>) call(h, "getSamples")) {
                        Instant t = (Instant) call(smp, "getTime");
                        if (t.isBefore(s0) || t.isAfter(s1)) continue;
                        long bpm = ((Number) call(smp, "getBeatsPerMinute")).longValue(); sum += bpm; n++; max = Math.max(max, bpm);
                    }
                    if (n > 0) { o.put("hr", sum / n); o.put("hrMax", max); }
                    ses.put(o);
                }
            } catch (Throwable t) { errors.add("entrenamientos: " + msg(t)); }

            // Peso
            JSONArray w = new JSONArray();
            try {
                for (Object r : readAll(hcm, "WeightRecord", a.minusSeconds(86400L * 60), b)) {
                    JSONObject o = new JSONObject();
                    o.put("date", day((Instant) call(r, "getTime"), z));
                    o.put("kg", Math.round(((Number) call(call(r, "getWeight"), "getInGrams")).doubleValue() / 100.0) / 10.0);
                    w.put(o);
                }
            } catch (Throwable t) { errors.add("peso: " + msg(t)); }

            JSONObject dj = new JSONObject();
            for (Map.Entry<String, JSONObject> e : dmap.entrySet()) dj.put(e.getKey(), e.getValue());
            out.put("stepSources", stepSrcs);
            out.put("ok", true); out.put("days", dj); out.put("sessions", ses); out.put("weights", w);
            if (!errors.isEmpty()) out.put("errors", new JSONArray(errors));
        } catch (Throwable t) {
            try { out.put("ok", false); out.put("error", msg(t)); } catch (Exception e) { /* nada */ }
        }
        return out.toString();
    }

    /** Paquete de la app que escribió el registro (Zepp, Fitbit, Google Fit…). */
    private static String origin(Object rec) {
        try { return String.valueOf(call(call(call(rec, "getMetadata"), "getDataOrigin"), "getPackageName")); } catch (Throwable t) { return ""; }
    }

    private static double[] span(Object rec, double value) throws Exception {
        return new double[]{((Instant) call(rec, "getStartTime")).toEpochMilli(), ((Instant) call(rec, "getEndTime")).toEpochMilli(), value};
    }

    /** Suma dentro del entreno tomando, en cada tramo, el registro con mayor ritmo (evita contar dos veces series paralelas). */
    static double maxSum(List<double[]> recs, Instant s0, Instant s1) {
        double lo = s0.toEpochMilli(), hi = s1.toEpochMilli();
        java.util.TreeSet<Double> cuts = new java.util.TreeSet<Double>(); cuts.add(lo); cuts.add(hi);
        List<double[]> inst = new ArrayList<double[]>(); double instMax = 0;
        for (double[] r : recs) {
            if (r[1] <= r[0]) { if (r[0] >= lo && r[0] <= hi) instMax = Math.max(instMax, r[2]); continue; }
            if (r[1] <= lo || r[0] >= hi) continue;
            cuts.add(Math.max(lo, r[0])); cuts.add(Math.min(hi, r[1])); inst.add(r);
        }
        double total = 0; Double prev = null;
        for (Double c : cuts) {
            if (prev != null && c > prev) {
                double best = 0;
                for (double[] r : inst) if (r[0] <= prev && r[1] >= c) best = Math.max(best, r[2] / (r[1] - r[0]));
                total += best * (c - prev);
            }
            prev = c;
        }
        return Math.max(total, instMax);
    }

    /** Fracción de un registro de intervalo (calorías, distancia) que cae dentro del entrenamiento. */
    private static double overlap(Object rec, Instant s0, Instant s1) throws Exception {
        long a = ((Instant) call(rec, "getStartTime")).toEpochMilli(), b = ((Instant) call(rec, "getEndTime")).toEpochMilli();
        long lo = Math.max(a, s0.toEpochMilli()), hi = Math.min(b, s1.toEpochMilli());
        if (hi <= lo) return 0;
        return b > a ? (double) (hi - lo) / (b - a) : 1;
    }

    private static Map<Integer, String> typeNames() {
        Map<Integer, String> m = new HashMap<Integer, String>();
        try {
            for (java.lang.reflect.Field f : cls(P + "datatypes.ExerciseSessionType").getFields())
                if (f.getName().startsWith("EXERCISE_SESSION_TYPE_") && f.getType() == int.class) m.put(f.getInt(null), f.getName().substring(22));
        } catch (Throwable t) { /* nada */ }
        return m;
    }

    private static String msg(Throwable t) {
        while (t.getCause() != null && t instanceof java.lang.reflect.InvocationTargetException) t = t.getCause();
        if (t instanceof java.lang.reflect.InvocationTargetException && ((java.lang.reflect.InvocationTargetException) t).getTargetException() != null) t = ((java.lang.reflect.InvocationTargetException) t).getTargetException();
        if (t instanceof SecurityException) return "falta permiso";
        return t.getClass().getSimpleName() + (t.getMessage() != null ? ": " + t.getMessage() : "");
    }
}
