package pk.mobileshop.offline;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;

/**
 * The offline app (ADR-196): the shop's server runs inside this app, on this phone. The process
 * starts it once; while a screen of the app is open, a small notice keeps Android from freezing
 * the process (a print page is opened in Chrome and must still be answered).
 */
public class OfflineApp extends Application implements Application.ActivityLifecycleCallbacks {

    @Override
    public void onCreate() {
        super.onCreate();
        LocalServer.start(this);
        registerActivityLifecycleCallbacks(this);
    }

    @Override
    public void onActivityResumed(Activity activity) {
        // from a screen in front only: Android refuses a foreground service started from behind
        KeepAlive.start(activity);
    }

    @Override public void onActivityCreated(Activity activity, Bundle state) {}
    @Override public void onActivityStarted(Activity activity) {}
    @Override public void onActivityPaused(Activity activity) {}
    @Override public void onActivityStopped(Activity activity) {}
    @Override public void onActivitySaveInstanceState(Activity activity, Bundle state) {}
    @Override public void onActivityDestroyed(Activity activity) {}
}
