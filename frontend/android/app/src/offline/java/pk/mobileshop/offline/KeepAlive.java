package pk.mobileshop.offline;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import pk.mobileshop.app.R;

/**
 * A foreground service with nothing to do but exist: while it runs, Android does not freeze or
 * end the app's process, so the shop's server keeps answering when the app is behind another
 * (Chrome showing a bill to print). It ends with the app.
 */
public class KeepAlive extends Service {
    private static final String TAG = "MobileShopServer";
    private static final String CHANNEL = "mobileshop.server";
    private static final int ID = 1;

    static void start(Context context) {
        try {
            Intent intent = new Intent(context, KeepAlive.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
            else context.startService(intent);
        } catch (Exception e) {
            // the app still works while it is in front; only printing from Chrome may wait
            Log.w(TAG, "the keep-alive notice could not start", e);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            Notification notice = notice();
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(ID, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(ID, notice);
            }
        } catch (Exception e) {
            Log.w(TAG, "the keep-alive notice could not be shown", e);
            stopSelf();
        }
        return START_STICKY;
    }

    private Notification notice() {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(
                CHANNEL, getString(R.string.offline_notice_channel), NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, CHANNEL);
        } else {
            b = new Notification.Builder(this);
        }
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open != null) {
            b.setContentIntent(android.app.PendingIntent.getActivity(
                this, 0, open, android.app.PendingIntent.FLAG_IMMUTABLE));
        }
        return b.setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(getString(R.string.offline_notice_text))
            .setOngoing(true)
            .build();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // the app was swiped away: nothing is left to keep alive
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
