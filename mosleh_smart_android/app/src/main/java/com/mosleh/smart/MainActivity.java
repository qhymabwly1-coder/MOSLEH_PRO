package com.mosleh.smart;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.database.sqlite.SQLiteDatabase;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * MOSLEH PRO bootstrap activity.
 * The local accounting database is copied once and retained across app updates.
 */
public class MainActivity extends Activity {
    private static final String DATABASE_NAME = "mosleh_pro.db";
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        initializeDatabase();

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        webView.setWebViewClient(new WebViewClient());
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private void initializeDatabase() {
        File dbFile = getDatabasePath(DATABASE_NAME);
        if (!dbFile.exists()) {
            File parent = dbFile.getParentFile();
            if (parent != null && !parent.exists() && !parent.mkdirs()) {
                throw new IllegalStateException("تعذر إنشاء مجلد قاعدة بيانات المصلح برو");
            }
            try (InputStream in = getAssets().open("mosleh_database_v2.db");
                 FileOutputStream out = new FileOutputStream(dbFile)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                out.flush();
            } catch (Exception e) {
                throw new IllegalStateException("تعذر تهيئة قاعدة بيانات المصلح برو", e);
            }
        }

        // Fail fast if the copied database cannot be opened.
        try (SQLiteDatabase database = SQLiteDatabase.openDatabase(
                dbFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READWRITE)) {
            database.rawQuery("PRAGMA quick_check", null).close();
        } catch (Exception e) {
            throw new IllegalStateException("قاعدة بيانات المصلح برو غير قابلة للفتح", e);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript("goHomeFromAndroidBack()", null);
        } else {
            super.onBackPressed();
        }
    }
}
