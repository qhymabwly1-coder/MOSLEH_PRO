package com.mosleh.smart;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Color;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.ContactsContract;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * MOSLEH PRO main activity with high-performance SQLite bridge and native helpers.
 */
public class MainActivity extends Activity {
    private static final String DATABASE_NAME = "mosleh_pro.db";
    private static final int REQ_PICK_CONTACT = 1001;
    private final Object dbLock = new Object();

    private WebView webView;
    private SQLiteDatabase db;
    private boolean isExternalPickerOpen = false;
    private CancellationSignal biometricCancellationSignal;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(Color.parseColor("#063523"));
        }
        initializeDatabase();

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setDatabaseEnabled(true);

        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new MoslehDbBridge(), "MoslehDB");

        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (!isExternalPickerOpen && webView != null) {
            webView.evaluateJavascript(
                    "if(typeof window.onAppPaused==='function'){window.onAppPaused();}", null
            );
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (isExternalPickerOpen) {
            isExternalPickerOpen = false;
        } else if (webView != null) {
            webView.evaluateJavascript(
                    "if(typeof window.onAppResumed==='function'){window.onAppResumed();}", null
            );
        }
    }

    private void notifyBiometricResult(String status, String message) {
        runOnUiThread(() -> {
            if (webView != null) {
                String js = "if(typeof window.onBiometricResult==='function'){window.onBiometricResult("
                        + JSONObject.quote(status) + ","
                        + JSONObject.quote(message != null ? message : "") + ");}";
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private void initializeDatabase() {
        synchronized (dbLock) {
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

            try {
                db = SQLiteDatabase.openDatabase(
                        dbFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READWRITE);
                execPragma(db, "PRAGMA quick_check");
                execPragma(db, "PRAGMA foreign_keys = ON");
                execPragma(db, "PRAGMA journal_mode = WAL");
                execPragma(db, "PRAGMA synchronous = FULL");
                execPragma(db, "PRAGMA busy_timeout = 5000");
                execPragma(db, "PRAGMA cache_size = -16000");
                execPragma(db, "PRAGMA temp_store = MEMORY");

                runMigrations(db);
            } catch (Exception e) {
                throw new IllegalStateException("قاعدة بيانات المصلح برو غير قابلة للفتح أو الترقية", e);
            }
        }
    }

    private void execPragma(SQLiteDatabase database, String pragmaSql) {
        try (Cursor c = database.rawQuery(pragmaSql, null)) {
            c.moveToFirst();
        }
    }

    private void runMigrations(SQLiteDatabase database) {
        int currentVersion = 0;
        try (Cursor c = database.rawQuery("SELECT COALESCE(MAX(version), 0) FROM schema_migrations", null)) {
            if (c.moveToFirst()) {
                currentVersion = c.getInt(0);
            }
        } catch (Exception ignored) {
            currentVersion = 0;
        }

        if (currentVersion < 3) {
            database.beginTransaction();
            try {
                database.execSQL(
                        "CREATE TABLE IF NOT EXISTS fiscal_years (" +
                        "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                        "year_label TEXT NOT NULL UNIQUE," +
                        "start_date TEXT NOT NULL," +
                        "end_date TEXT NOT NULL," +
                        "status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed'))," +
                        "is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0,1))," +
                        "closing_entry_id INTEGER REFERENCES journal_entries(id)," +
                        "opening_entry_id INTEGER REFERENCES journal_entries(id)," +
                        "closed_at TEXT," +
                        "closed_by TEXT," +
                        "notes TEXT NOT NULL DEFAULT ''," +
                        "created_at TEXT NOT NULL DEFAULT (datetime('now'))" +
                        ")"
                );
                database.execSQL(
                        "INSERT OR IGNORE INTO fiscal_years(year_label, start_date, end_date, status, is_current) " +
                        "VALUES (strftime('%Y','now'), strftime('%Y','now') || '-01-01', strftime('%Y','now') || '-12-31', 'open', 1)"
                );
                database.execSQL(
                        "INSERT OR IGNORE INTO accounting_accounts(account_code, account_name, account_type, normal_side, is_system) " +
                        "VALUES ('3100', 'الأرباح المحتجزة/المدورة', 'equity', 'credit', 1)"
                );
                addColumnIfMissing(database, "journal_entries", "fiscal_year_id", "INTEGER REFERENCES fiscal_years(id)");
                addColumnIfMissing(database, "sales_invoices", "fiscal_year_id", "INTEGER REFERENCES fiscal_years(id)");
                addColumnIfMissing(database, "receipts", "fiscal_year_id", "INTEGER REFERENCES fiscal_years(id)");
                addColumnIfMissing(database, "payments", "fiscal_year_id", "INTEGER REFERENCES fiscal_years(id)");
                addColumnIfMissing(database, "grower_advances", "fiscal_year_id", "INTEGER REFERENCES fiscal_years(id)");

                database.execSQL("UPDATE journal_entries SET fiscal_year_id = (SELECT id FROM fiscal_years WHERE is_current = 1 LIMIT 1) WHERE fiscal_year_id IS NULL");
                database.execSQL("UPDATE sales_invoices SET fiscal_year_id = (SELECT id FROM fiscal_years WHERE is_current = 1 LIMIT 1) WHERE fiscal_year_id IS NULL");
                database.execSQL("UPDATE receipts SET fiscal_year_id = (SELECT id FROM fiscal_years WHERE is_current = 1 LIMIT 1) WHERE fiscal_year_id IS NULL");
                database.execSQL("UPDATE payments SET fiscal_year_id = (SELECT id FROM fiscal_years WHERE is_current = 1 LIMIT 1) WHERE fiscal_year_id IS NULL");
                database.execSQL("UPDATE grower_advances SET fiscal_year_id = (SELECT id FROM fiscal_years WHERE is_current = 1 LIMIT 1) WHERE fiscal_year_id IS NULL");

                database.execSQL("CREATE INDEX IF NOT EXISTS idx_fy_current ON fiscal_years(is_current, status)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_journal_fy_date ON journal_entries(fiscal_year_id, entry_date, status)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_journal_lines_acc_party ON journal_lines(account_id, party_id)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_sales_fy_date ON sales_invoices(fiscal_year_id, invoice_date, status)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_receipts_fy_date ON receipts(fiscal_year_id, receipt_date, status)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_payments_fy_date ON payments(fiscal_year_id, payment_date, status)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_advances_fy_date ON grower_advances(fiscal_year_id, advance_date, status)");

                database.execSQL(
                        "INSERT OR REPLACE INTO schema_migrations(version, description) " +
                        "VALUES (3, 'Add fiscal years for annual closing and high-volume composite indexes')"
                );
                database.setTransactionSuccessful();
            } finally {
                database.endTransaction();
            }
        }
    }

    private void addColumnIfMissing(SQLiteDatabase database, String table, String column, String definition) {
        boolean exists = false;
        try (Cursor c = database.rawQuery("PRAGMA table_info(" + table + ")", null)) {
            int nameIdx = c.getColumnIndex("name");
            while (c.moveToNext()) {
                if (nameIdx >= 0 && column.equalsIgnoreCase(c.getString(nameIdx))) {
                    exists = true;
                    break;
                }
            }
        }
        if (!exists) {
            database.execSQL("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
        }
    }

    private String normalizePhone(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.startsWith("00")) digits = digits.substring(2);
        if (digits.startsWith("0") && digits.length() == 10) {
            digits = "967" + digits.substring(1);
        } else if (digits.length() == 9 && digits.startsWith("7")) {
            digits = "967" + digits;
        }
        return digits;
    }

    private class MoslehDbBridge {

        @JavascriptInterface
        public boolean isBiometricAvailable() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                return false;
            }
            return getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                    || getPackageManager().hasSystemFeature(PackageManager.FEATURE_FACE);
        }

        @JavascriptInterface
        public void authenticateBiometric(String title, String subtitle, String negativeText) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                    notifyBiometricResult("unavailable", "الجهاز لا يدعم البصمة المدمجة");
                    return;
                }
                try {
                    if (biometricCancellationSignal != null) {
                        biometricCancellationSignal.cancel();
                    }
                    biometricCancellationSignal = new CancellationSignal();

                    BiometricPrompt prompt = new BiometricPrompt.Builder(MainActivity.this)
                            .setTitle(title != null && !title.isEmpty() ? title : "المصلح برو")
                            .setSubtitle(subtitle != null && !subtitle.isEmpty() ? subtitle : "ضع إصبعك لفتح التطبيق")
                            .setNegativeButton(
                                    negativeText != null && !negativeText.isEmpty() ? negativeText : "استخدام الرمز",
                                    getMainExecutor(),
                                    (dialog, which) -> notifyBiometricResult("cancel", "")
                            )
                            .build();

                    prompt.authenticate(
                            biometricCancellationSignal,
                            getMainExecutor(),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                    notifyBiometricResult("success", "");
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, CharSequence errString) {
                                    notifyBiometricResult("error", errString != null ? errString.toString() : "");
                                }

                                @Override
                                public void onAuthenticationFailed() {
                                    notifyBiometricResult("failed", "البصمة غير مطابقة");
                                }
                            }
                    );
                } catch (Exception e) {
                    notifyBiometricResult("error", e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public String query(String sql, String paramsJson) {
            synchronized (dbLock) {
                JSONObject response = new JSONObject();
                try {
                    String[] args = parseStringParams(paramsJson);
                    JSONArray rows = new JSONArray();
                    try (Cursor cursor = db.rawQuery(sql, args)) {
                        int colCount = cursor.getColumnCount();
                        String[] colNames = cursor.getColumnNames();
                        while (cursor.moveToNext()) {
                            JSONObject row = new JSONObject();
                            for (int i = 0; i < colCount; i++) {
                                switch (cursor.getType(i)) {
                                    case Cursor.FIELD_TYPE_NULL:
                                        row.put(colNames[i], JSONObject.NULL);
                                        break;
                                    case Cursor.FIELD_TYPE_INTEGER:
                                        row.put(colNames[i], cursor.getLong(i));
                                        break;
                                    case Cursor.FIELD_TYPE_FLOAT:
                                        row.put(colNames[i], cursor.getDouble(i));
                                        break;
                                    case Cursor.FIELD_TYPE_STRING:
                                    default:
                                        row.put(colNames[i], cursor.getString(i));
                                        break;
                                }
                            }
                            rows.put(row);
                        }
                    }
                    response.put("ok", true);
                    response.put("rows", rows);
                } catch (Exception e) {
                    putError(response, e);
                }
                return response.toString();
            }
        }

        @JavascriptInterface
        public String execute(String sql, String paramsJson) {
            synchronized (dbLock) {
                JSONObject response = new JSONObject();
                try {
                    Object[] args = parseObjectParams(paramsJson, null);
                    if (args != null && args.length > 0) {
                        db.execSQL(sql, args);
                    } else {
                        db.execSQL(sql);
                    }
                    long[] meta = getLastWriteMeta();
                    response.put("ok", true);
                    response.put("lastInsertRowId", meta[0]);
                    response.put("changes", meta[1]);
                } catch (Exception e) {
                    putError(response, e);
                }
                return response.toString();
            }
        }

        @JavascriptInterface
        public String runTransaction(String statementsJson) {
            synchronized (dbLock) {
                JSONObject response = new JSONObject();
                List<Long> insertedIds = new ArrayList<>();
                JSONArray results = new JSONArray();
                try {
                    JSONArray statements = new JSONArray(statementsJson);
                    db.beginTransactionNonExclusive();
                    try {
                        for (int i = 0; i < statements.length(); i++) {
                            JSONObject stmt = statements.getJSONObject(i);
                            String sql = stmt.getString("sql");
                            String pJson = stmt.has("params") && !stmt.isNull("params")
                                    ? stmt.getJSONArray("params").toString()
                                    : null;

                            Object[] args = parseObjectParams(pJson, insertedIds);
                            if (args != null && args.length > 0) {
                                db.execSQL(sql, args);
                            } else {
                                db.execSQL(sql);
                            }

                            long[] meta = getLastWriteMeta();
                            insertedIds.add(meta[0]);

                            JSONObject resItem = new JSONObject();
                            resItem.put("lastInsertRowId", meta[0]);
                            resItem.put("changes", meta[1]);
                            results.put(resItem);
                        }
                        db.setTransactionSuccessful();
                    } finally {
                        db.endTransaction();
                    }
                    response.put("ok", true);
                    response.put("results", results);
                } catch (Exception e) {
                    putError(response, e);
                }
                return response.toString();
            }
        }

        @JavascriptInterface
        public String getDbInfo() {
            synchronized (dbLock) {
                JSONObject response = new JSONObject();
                try {
                    File dbFile = getDatabasePath(DATABASE_NAME);
                    int version = 0;
                    String sqliteVersion = "";
                    try (Cursor c = db.rawQuery("SELECT COALESCE(MAX(version),0), sqlite_version() FROM schema_migrations", null)) {
                        if (c.moveToFirst()) {
                            version = c.getInt(0);
                            sqliteVersion = c.getString(1);
                        }
                    }
                    response.put("ok", true);
                    response.put("sizeBytes", dbFile.exists() ? dbFile.length() : 0);
                    response.put("schemaVersion", version);
                    response.put("sqliteVersion", sqliteVersion);
                } catch (Exception e) {
                    putError(response, e);
                }
                return response.toString();
            }
        }

        @JavascriptInterface
        public void pickContact() {
            runOnUiThread(() -> {
                try {
                    isExternalPickerOpen = true;
                    Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
                    startActivityForResult(intent, REQ_PICK_CONTACT);
                } catch (Exception ignored) {
                    isExternalPickerOpen = false;
                }
            });
        }

        @JavascriptInterface
        public void shareWhatsApp(String phone, String text) {
            runOnUiThread(() -> {
                try {
                    String p = normalizePhone(phone);
                    String url = "https://wa.me/" + p + "?text=" + Uri.encode(text != null ? text : "");
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void sendSms(String phone, String text) {
            runOnUiThread(() -> {
                try {
                    String p = normalizePhone(phone);
                    Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + p));
                    intent.putExtra("sms_body", text != null ? text : "");
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void copyText(String text) {
            runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("MoslehPro", text != null ? text : ""));
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_CONTACT && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            String[] projection = {
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            try (Cursor c = getContentResolver().query(uri, projection, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String name = c.getString(0);
                    String phone = c.getString(1);
                    String js = "if(typeof window.onContactPicked==='function'){window.onContactPicked("
                            + JSONObject.quote(name != null ? name : "") + ","
                            + JSONObject.quote(phone != null ? phone : "") + ");}";
                    if (webView != null) {
                        webView.evaluateJavascript(js, null);
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    private long[] getLastWriteMeta() {
        long lastId = 0;
        long changes = 0;
        try (Cursor c = db.rawQuery("SELECT last_insert_rowid(), changes()", null)) {
            if (c.moveToFirst()) {
                lastId = c.getLong(0);
                changes = c.getLong(1);
            }
        }
        return new long[]{lastId, changes};
    }

    private String[] parseStringParams(String paramsJson) throws Exception {
        if (paramsJson == null || paramsJson.trim().isEmpty()) return null;
        JSONArray arr = new JSONArray(paramsJson);
        if (arr.length() == 0) return null;
        String[] args = new String[arr.length()];
        for (int i = 0; i < arr.length(); i++) {
            Object val = arr.get(i);
            args[i] = (val == null || val == JSONObject.NULL) ? "" : String.valueOf(val);
        }
        return args;
    }

    private Object[] parseObjectParams(String paramsJson, List<Long> insertedIds) throws Exception {
        if (paramsJson == null || paramsJson.trim().isEmpty()) return null;
        JSONArray arr = new JSONArray(paramsJson);
        if (arr.length() == 0) return null;
        Object[] args = new Object[arr.length()];
        for (int i = 0; i < arr.length(); i++) {
            Object val = arr.get(i);
            if (val == null || val == JSONObject.NULL) {
                args[i] = null;
            } else if (val instanceof String && insertedIds != null && !insertedIds.isEmpty()) {
                String s = (String) val;
                if ("$LAST_ID".equals(s)) {
                    args[i] = insertedIds.get(insertedIds.size() - 1);
                } else if (s.startsWith("$REF_")) {
                    int idx = Integer.parseInt(s.substring(5));
                    args[i] = insertedIds.get(idx);
                } else {
                    args[i] = s;
                }
            } else {
                args[i] = val;
            }
        }
        return args;
    }

    private void putError(JSONObject response, Exception e) {
        try {
            response.put("ok", false);
            response.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if(typeof goHomeFromAndroidBack==='function'){goHomeFromAndroidBack();}else if(window.MoslehDB){MoslehDB.exitApp();}",
                    null
            );
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (biometricCancellationSignal != null) {
            biometricCancellationSignal.cancel();
        }
        synchronized (dbLock) {
            if (db != null && db.isOpen()) {
                db.close();
            }
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
