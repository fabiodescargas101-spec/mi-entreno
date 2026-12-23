package com.misgastos.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Vuelve a ocultar los montos del widget al pasar el minuto. */
public class OcultarMontos extends JobService {
    @Override
    public boolean onStartJob(JobParameters p) {
        GastosWidget.hide(this);
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return true;
    }
}
