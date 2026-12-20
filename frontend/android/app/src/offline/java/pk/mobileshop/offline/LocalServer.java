package pk.mobileshop.offline;

import android.content.Context;
import android.util.Log;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

/**
 * Starts Python and the shop's server (backend/app/android.py) on a thread of its own. The server
 * listens on this phone only (127.0.0.1). The data folder is the app's private storage; a failure
 * is left in start-error.txt there, which the app's wait screen shows.
 */
final class LocalServer {
    private static final String TAG = "MobileShopServer";
    /** the same names as backend/app/android.py and frontend/src/lib/localServer.ts */
    static final String DATA_FOLDER = "mobileshop";
    static final String ERROR_FILE = "start-error.txt";

    private static boolean started;

    private LocalServer() {}

    static synchronized void start(Context context) {
        if (started) return;
        started = true;
        final Context app = context.getApplicationContext();
        final File data = new File(app.getFilesDir(), DATA_FOLDER);
        Thread t = new Thread(() -> {
            try {
                //noinspection ResultOfMethodCallIgnored
                data.mkdirs();
                if (!Python.isStarted()) Python.start(new AndroidPlatform(app));
                // does not return while the server runs
                Python.getInstance().getModule("app.android").callAttr("start", data.getAbsolutePath());
            } catch (Throwable e) {
                Log.e(TAG, "the server did not start", e);
                note(data, e);
            }
        }, "mobileshop-server");
        t.setDaemon(true);
        t.start();
    }

    /** Python writes its own reason first; this is for a failure before or outside it. */
    private static void note(File data, Throwable e) {
        File f = new File(data, ERROR_FILE);
        if (f.length() > 0) return;
        StringWriter text = new StringWriter();
        e.printStackTrace(new PrintWriter(text));
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(text.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            // nothing more can be done: the reason is in the log
        }
    }
}
