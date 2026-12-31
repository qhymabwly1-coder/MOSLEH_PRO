package com.mosleh.smart;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.graphics.Color;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.ContactsContract;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * MOSLEH PRO main activity with SQLite bridge, biometrics, SAF backup/restore,
 * printing, sharing, CSV export, dialer, and batched bulk contacts import.
 */
public class MainActivity extends Activity {
    private static final String DATABASE_NAME = "mosleh_pro.db";
    private static final String PREFS_NAME = "mosleh_native_prefs";
    private static final String KEY_BACKUP_TREE_URI = "backup_tree_uri";
    private static final String KEY_LAST_AUTO_BACKUP = "last_auto_backup";

    private static final int REQ_PICK_CONTACT = 1001;
    private static final int REQ_PICK_FOLDER = 1002;
    private static final int REQ_CREATE_BACKUP = 1003;
    private static final int REQ_RESTORE_BACKUP = 1004;
    private static final int REQ_PERM_CONTACTS = 1005;

    private final Object dbLock = new Object();

    private WebView webView;
    private WebView activePrintWebView;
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

    private void notifyJs(String fnName, String status, String message) {
        runOnUiThread(() -> {
            if (webView != null) {
                String js = "if(typeof window." + fnName + "==='function'){window." + fnName + "("
                        + JSONObject.quote(status != null ? status : "") + ","
                        + JSONObject.quote(message != null ? message : "") + ");}";
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private void notifyJsRaw(String js) {
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    private SharedPreferences getPrefs() {
        return getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
    }

    private String formatTimestamp(String pattern) {
        return new SimpleDateFormat(pattern, Locale.US).format(new Date());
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
                    copyStream(in, out);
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

    private void copyStream(InputStream in, OutputStream out) throws Exception {
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        out.flush();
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

        if (currentVersion < 4) {
            database.beginTransaction();
            try {
                addColumnIfMissing(database, "sales_lines", "payment_type", "TEXT NOT NULL DEFAULT 'credit'");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_sales_lines_buyer_inv ON sales_lines(buyer_id, invoice_id)");
                database.execSQL(
                        "INSERT OR REPLACE INTO schema_migrations(version, description) " +
                        "VALUES (4, 'Add payment_type (cash/credit) to sales_lines and buyer index')"
                );
                database.setTransactionSuccessful();
            } finally {
                database.endTransaction();
            }
        }

        if (currentVersion < 5) {
            database.beginTransaction();
            try {
                addColumnIfMissing(database, "parties", "alt_phones", "TEXT NOT NULL DEFAULT ''");
                addColumnIfMissing(database, "parties", "contact_id", "TEXT NOT NULL DEFAULT ''");
                addColumnIfMissing(database, "parties", "normalized_phone", "TEXT NOT NULL DEFAULT ''");

                try (Cursor c = database.rawQuery(
                        "SELECT id, phone FROM parties WHERE phone IS NOT NULL AND phone != '' AND (normalized_phone IS NULL OR normalized_phone = '')",
                        null)) {
                    SQLiteStatement upd = database.compileStatement("UPDATE parties SET normalized_phone = ? WHERE id = ?");
                    while (c.moveToNext()) {
                        long id = c.getLong(0);
                        String norm = normalizePhone(c.getString(1));
                        upd.clearBindings();
                        upd.bindString(1, norm);
                        upd.bindLong(2, id);
                        upd.executeUpdateDelete();
                    }
                    upd.close();
                }

                database.execSQL("CREATE INDEX IF NOT EXISTS idx_parties_norm_phone ON parties(normalized_phone)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_parties_contact_id ON parties(contact_id)");
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_parties_type_active ON parties(party_type, is_active)");

                database.execSQL(
                        "INSERT OR REPLACE INTO schema_migrations(version, description) " +
                        "VALUES (5, 'Add alt_phones, contact_id, normalized_phone and indexes to parties for bulk contacts import')"
                );
                database.setTransactionSuccessful();
            } finally {
                database.endTransaction();
            }
        }

        if (currentVersion < 6) {
            database.beginTransaction();
            try {
                addColumnIfMissing(database, "parties", "credit_limit_minor", "INTEGER NOT NULL DEFAULT 0");
                addColumnIfMissing(database, "parties", "archived_before_entry_id", "INTEGER NOT NULL DEFAULT 0");
                database.execSQL(
                        "CREATE TABLE IF NOT EXISTS party_settlements (" +
                        "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                        "party_id INTEGER NOT NULL REFERENCES parties(id)," +
                        "settlement_type TEXT NOT NULL," +
                        "settlement_date TEXT NOT NULL," +
                        "amount_minor INTEGER NOT NULL DEFAULT 0," +
                        "journal_entry_id INTEGER," +
                        "notes TEXT NOT NULL DEFAULT ''," +
                        "is_undone INTEGER NOT NULL DEFAULT 0," +
                        "created_at TEXT NOT NULL DEFAULT (datetime('now'))" +
                        ")"
                );
                database.execSQL("CREATE INDEX IF NOT EXISTS idx_party_settlements_party ON party_settlements(party_id, is_undone)");
                database.execSQL(
                        "INSERT OR REPLACE INTO schema_migrations(version, description) " +
                        "VALUES (6, 'Add credit limit, archived ledger page marker, and party_settlements log')"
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

    private boolean checkContactsPerm() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        return checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED;
    }

    private static class RawContact {
        String id;
        String name;
        String primaryPhone = "";
        List<String> altPhones = new ArrayList<>();
        Set<String> seenNorm = new HashSet<>();
    }

    private Uri writeDbToUri(Uri targetUri) throws Exception {
        synchronized (dbLock) {
            if (db != null && db.isOpen()) {
                execPragma(db, "PRAGMA wal_checkpoint(TRUNCATE)");
            }
            File dbFile = getDatabasePath(DATABASE_NAME);
            try (InputStream in = new FileInputStream(dbFile);
                 OutputStream out = getContentResolver().openOutputStream(targetUri)) {
                if (out == null) throw new IllegalStateException("تعذر فتح ملف الوجهة للكتابة");
                copyStream(in, out);
            }
        }
        return targetUri;
    }

    private String writeDbToSavedFolder(String fileName) throws Exception {
        String uriStr = getPrefs().getString(KEY_BACKUP_TREE_URI, "");
        if (uriStr == null || uriStr.isEmpty()) return null;
        Uri treeUri = Uri.parse(uriStr);
        String docId = DocumentsContract.getTreeDocumentId(treeUri);
        Uri dirUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
        Uri fileUri = DocumentsContract.createDocument(getContentResolver(), dirUri, "application/octet-stream", fileName);
        if (fileUri == null) throw new IllegalStateException("تعذر إنشاء ملف النسخة داخل المجلد");
        writeDbToUri(fileUri);
        return fileName;
    }

    private void restoreDatabaseFromUri(Uri sourceUri) {
        File tempFile = new File(getCacheDir(), "mosleh_restore_tmp.db");
        try {
            try (InputStream in = getContentResolver().openInputStream(sourceUri);
                 FileOutputStream out = new FileOutputStream(tempFile)) {
                if (in == null) throw new IllegalStateException("تعذر قراءة الملف المختار");
                copyStream(in, out);
            }

            boolean valid = false;
            try (SQLiteDatabase testDb = SQLiteDatabase.openDatabase(
                    tempFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY);
                 Cursor c = testDb.rawQuery(
                         "SELECT name FROM sqlite_master WHERE type='table' AND name='sales_invoices'", null)) {
                valid = c.moveToFirst();
            }
            if (!valid) {
                throw new IllegalStateException("الملف المختار ليس قاعدة بيانات صالحة لتطبيق المصلح برو");
            }

            try {
                writeDbToSavedFolder("mosleh_before_restore_" + formatTimestamp("yyyyMMdd_HHmm") + ".db");
            } catch (Exception ignored) {
            }

            synchronized (dbLock) {
                if (db != null && db.isOpen()) {
                    db.close();
                }
                File dbFile = getDatabasePath(DATABASE_NAME);
                new File(dbFile.getAbsolutePath() + "-wal").delete();
                new File(dbFile.getAbsolutePath() + "-shm").delete();
                try (InputStream in = new FileInputStream(tempFile);
                     FileOutputStream out = new FileOutputStream(dbFile)) {
                    copyStream(in, out);
                }
            }
            initializeDatabase();
            notifyJs("onBackupResult", "restore_ok", "تمت استعادة النسخة الاحتياطية بنجاح");
        } catch (Exception e) {
            notifyJs("onBackupResult", "error", e.getMessage() != null ? e.getMessage() : "فشل استعادة النسخة");
        } finally {
            if (tempFile.exists()) tempFile.delete();
        }
    }

    private class MoslehDbBridge {

        @JavascriptInterface
        public void dialPhone(String phone) {
            runOnUiThread(() -> {
                try {
                    String clean = phone != null ? phone.replaceAll("[^0-9+]", "") : "";
                    if (clean.isEmpty()) return;
                    isExternalPickerOpen = true;
                    Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + clean));
                    startActivity(intent);
                } catch (Exception ignored) {
                    isExternalPickerOpen = false;
                }
            });
        }

        @JavascriptInterface
        public void shareCsvFile(String csvContent, String fileName) {
            new Thread(() -> {
                try {
                    String safeName = (fileName != null && !fileName.trim().isEmpty())
                            ? fileName : ("mosleh_statement_" + formatTimestamp("yyyyMMdd_HHmm") + ".csv");
                    if (!safeName.toLowerCase(Locale.US).endsWith(".csv")) safeName += ".csv";

                    byte[] utf8Bom = new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
                    byte[] body = (csvContent != null ? csvContent : "").getBytes(StandardCharsets.UTF_8);

                    Uri fileUri = null;
                    String treeStr = getPrefs().getString(KEY_BACKUP_TREE_URI, "");
                    if (treeStr != null && !treeStr.isEmpty()) {
                        try {
                            Uri treeUri = Uri.parse(treeStr);
                            String docId = DocumentsContract.getTreeDocumentId(treeUri);
                            Uri dirUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                            fileUri = DocumentsContract.createDocument(getContentResolver(), dirUri, "text/csv", safeName);
                            if (fileUri != null) {
                                try (OutputStream out = getContentResolver().openOutputStream(fileUri)) {
                                    if (out != null) {
                                        out.write(utf8Bom);
                                        out.write(body);
                                    }
                                }
                            }
                        } catch (Exception ignored) {
                            fileUri = null;
                        }
                    }

                    if (fileUri == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                        values.put(MediaStore.Downloads.MIME_TYPE, "text/csv");
                        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MoslehPro");
                        ContentResolver resolver = getContentResolver();
                        fileUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                        if (fileUri != null) {
                            try (OutputStream out = resolver.openOutputStream(fileUri)) {
                                if (out != null) {
                                    out.write(utf8Bom);
                                    out.write(body);
                                }
                            }
                        }
                    }

                    if (fileUri == null) {
                        notifyJs("onShareResult", "error", "تعذر إنشاء ملف Excel (CSV)");
                        return;
                    }

                    final Uri finalUri = fileUri;
                    runOnUiThread(() -> {
                        try {
                            isExternalPickerOpen = true;
                            Intent share = new Intent(Intent.ACTION_SEND);
                            share.setType("text/csv");
                            share.putExtra(Intent.EXTRA_STREAM, finalUri);
                            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(share, "إرسال كشف Excel"));
                        } catch (Exception e) {
                            isExternalPickerOpen = false;
                        }
                    });
                } catch (Exception e) {
                    notifyJs("onShareResult", "error", "فشل تصدير ملف Excel");
                }
            }).start();
        }

        @JavascriptInterface
        public boolean hasContactsPermission() {
            return checkContactsPerm();
        }

        @JavascriptInterface
        public void requestContactsPermission() {
            runOnUiThread(() -> {
                if (checkContactsPerm()) {
                    notifyJs("onContactsPermissionResult", "granted", "");
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    isExternalPickerOpen = true;
                    requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, REQ_PERM_CONTACTS);
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    isExternalPickerOpen = true;
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.fromParts("package", getPackageName(), null));
                    startActivity(intent);
                } catch (Exception ignored) {
                    isExternalPickerOpen = false;
                }
            });
        }

        @JavascriptInterface
        public void loadDeviceContactsBatch() {
            if (!checkContactsPerm()) {
                notifyJs("onContactsPermissionResult", "denied", "");
                return;
            }
            new Thread(() -> {
                try {
                    Map<String, RawContact> map = new LinkedHashMap<>();
                    ContentResolver cr = getContentResolver();

                    String[] cProj = {
                            ContactsContract.Contacts._ID,
                            ContactsContract.Contacts.DISPLAY_NAME_PRIMARY
                    };
                    try (Cursor c = cr.query(
                            ContactsContract.Contacts.CONTENT_URI,
                            cProj,
                            null,
                            null,
                            ContactsContract.Contacts.DISPLAY_NAME_PRIMARY + " COLLATE NOCASE ASC")) {
                        if (c != null) {
                            while (c.moveToNext()) {
                                String id = c.getString(0);
                                String name = c.getString(1);
                                if (id == null || name == null || name.trim().isEmpty()) continue;
                                RawContact rc = new RawContact();
                                rc.id = id;
                                rc.name = name.trim();
                                map.put(id, rc);
                            }
                        }
                    }

                    String[] pProj = {
                            ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                            ContactsContract.CommonDataKinds.Phone.NUMBER
                    };
                    try (Cursor p = cr.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, pProj, null, null, null)) {
                        if (p != null) {
                            while (p.moveToNext()) {
                                String cid = p.getString(0);
                                String num = p.getString(1);
                                if (cid == null || num == null || num.trim().isEmpty()) continue;
                                RawContact rc = map.get(cid);
                                if (rc == null) continue;
                                String clean = num.trim();
                                String norm = normalizePhone(clean);
                                if (norm.isEmpty() || rc.seenNorm.contains(norm)) continue;
                                rc.seenNorm.add(norm);
                                if (rc.primaryPhone.isEmpty()) {
                                    rc.primaryPhone = clean;
                                } else {
                                    rc.altPhones.add(clean);
                                }
                            }
                        }
                    }

                    List<RawContact> all = new ArrayList<>(map.values());
                    int total = all.size();
                    if (total == 0) {
                        notifyJsRaw("if(typeof window.onContactsBatch==='function'){window.onContactsBatch('[]',0,0,true);}");
                        return;
                    }

                    final int batchSize = 200;
                    for (int i = 0; i < total; i += batchSize) {
                        int end = Math.min(i + batchSize, total);
                        JSONArray arr = new JSONArray();
                        for (int j = i; j < end; j++) {
                            RawContact rc = all.get(j);
                            JSONObject obj = new JSONObject();
                            obj.put("id", rc.id);
                            obj.put("name", rc.name);
                            obj.put("phone", rc.primaryPhone);
                            obj.put("alt", rc.altPhones.isEmpty() ? "" : String.join(" | ", rc.altPhones));
                            arr.put(obj);
                        }
                        boolean done = (end >= total);
                        String js = "if(typeof window.onContactsBatch==='function'){window.onContactsBatch("
                                + JSONObject.quote(arr.toString()) + "," + end + "," + total + "," + done + ");}";
                        notifyJsRaw(js);
                        if (!done) Thread.sleep(15);
                    }
                } catch (Exception e) {
                    notifyJs("onContactsBatchError", "error", e.getMessage() != null ? e.getMessage() : "تعذر قراءة جهات الاتصال");
                }
            }).start();
        }

        @JavascriptInterface
        public void bulkImportParties(String itemsJson, String targetType) {
            final String safeType = "buyer".equals(targetType) ? "buyer" : "grower";
            new Thread(() -> {
                try {
                    JSONArray items = new JSONArray(itemsJson);
                    int total = items.length();
                    if (total == 0) {
                        notifyJsRaw("if(typeof window.onBulkImportProgress==='function'){window.onBulkImportProgress(0,0,0,0,true,'');}");
                        return;
                    }

                    Set<String> existingPhones = new HashSet<>();
                    Set<String> existingContacts = new HashSet<>();
                    synchronized (dbLock) {
                        try (Cursor c = db.rawQuery(
                                "SELECT phone, normalized_phone, contact_id, party_type FROM parties WHERE is_active = 1", null)) {
                            while (c.moveToNext()) {
                                String np = c.getString(1);
                                if (np == null || np.isEmpty()) np = normalizePhone(c.getString(0));
                                if (np != null && !np.isEmpty()) existingPhones.add(np);
                                String cid = c.getString(2);
                                String pt = c.getString(3);
                                if (cid != null && !cid.isEmpty() && safeType.equals(pt)) {
                                    existingContacts.add(cid);
                                }
                            }
                        }
                    }

                    int inserted = 0;
                    int skipped = 0;
                    final int chunkSize = 200;

                    for (int i = 0; i < total; i += chunkSize) {
                        int end = Math.min(i + chunkSize, total);
                        synchronized (dbLock) {
                            db.beginTransactionNonExclusive();
                            SQLiteStatement stmt = null;
                            try {
                                stmt = db.compileStatement(
                                        "INSERT INTO parties (party_type, full_name, phone, alt_phones, contact_id, normalized_phone, is_active) " +
                                        "VALUES (?, ?, ?, ?, ?, ?, 1)"
                                );
                                for (int j = i; j < end; j++) {
                                    JSONObject obj = items.getJSONObject(j);
                                    String name = obj.optString("name", "").trim();
                                    String phone = obj.optString("phone", "").trim();
                                    String alt = obj.optString("alt", "").trim();
                                    String cid = obj.optString("id", "").trim();

                                    if (name.isEmpty()) {
                                        skipped++;
                                        continue;
                                    }
                                    String normPhone = normalizePhone(phone);
                                    if (!normPhone.isEmpty() && existingPhones.contains(normPhone)) {
                                        skipped++;
                                        continue;
                                    }
                                    if (!cid.isEmpty() && existingContacts.contains(cid)) {
                                        skipped++;
                                        continue;
                                    }

                                    stmt.clearBindings();
                                    stmt.bindString(1, safeType);
                                    stmt.bindString(2, name);
                                    stmt.bindString(3, phone);
                                    stmt.bindString(4, alt);
                                    stmt.bindString(5, cid);
                                    stmt.bindString(6, normPhone);
                                    stmt.executeInsert();

                                    if (!normPhone.isEmpty()) existingPhones.add(normPhone);
                                    if (!cid.isEmpty()) existingContacts.add(cid);
                                    inserted++;
                                }
                                db.setTransactionSuccessful();
                            } finally {
                                if (stmt != null) stmt.close();
                                db.endTransaction();
                            }
                        }
                        boolean done = (end >= total);
                        String js = "if(typeof window.onBulkImportProgress==='function'){window.onBulkImportProgress("
                                + end + "," + total + "," + inserted + "," + skipped + "," + done + ",'');}";
                        notifyJsRaw(js);
                    }
                } catch (Exception e) {
                    String err = e.getMessage() != null ? e.getMessage() : "حدث خطأ أثناء الاستيراد";
                    String js = "if(typeof window.onBulkImportProgress==='function'){window.onBulkImportProgress(0,0,0,0,true,"
                            + JSONObject.quote(err) + ");}";
                    notifyJsRaw(js);
                }
            }).start();
        }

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
                    notifyJs("onBiometricResult", "unavailable", "الجهاز لا يدعم البصمة المدمجة");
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
                                    (dialog, which) -> notifyJs("onBiometricResult", "cancel", "")
                            )
                            .build();

                    prompt.authenticate(
                            biometricCancellationSignal,
                            getMainExecutor(),
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                    notifyJs("onBiometricResult", "success", "");
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, CharSequence errString) {
                                    notifyJs("onBiometricResult", "error", errString != null ? errString.toString() : "");
                                }

                                @Override
                                public void onAuthenticationFailed() {
                                    notifyJs("onBiometricResult", "failed", "البصمة غير مطابقة");
                                }
                            }
                    );
                } catch (Exception e) {
                    notifyJs("onBiometricResult", "error", e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void pickBackupFolder() {
            runOnUiThread(() -> {
                try {
                    isExternalPickerOpen = true;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    startActivityForResult(intent, REQ_PICK_FOLDER);
                } catch (Exception e) {
                    isExternalPickerOpen = false;
                    notifyJs("onBackupResult", "error", "تعذر فتح منتقي المجلدات");
                }
            });
        }

        @JavascriptInterface
        public String getBackupFolderName() {
            String uriStr = getPrefs().getString(KEY_BACKUP_TREE_URI, "");
            if (uriStr == null || uriStr.isEmpty()) return "";
            try {
                Uri uri = Uri.parse(uriStr);
                String seg = uri.getLastPathSegment();
                if (seg == null) return "مجلد محفوظ";
                int idx = seg.lastIndexOf(':');
                return idx >= 0 && idx + 1 < seg.length() ? seg.substring(idx + 1) : seg;
            } catch (Exception e) {
                return "مجلد محفوظ";
            }
        }

        @JavascriptInterface
        public void backupDatabase() {
            new Thread(() -> {
                String fileName = "mosleh_backup_" + formatTimestamp("yyyyMMdd_HHmm") + ".db";
                try {
                    String saved = writeDbToSavedFolder(fileName);
                    if (saved != null) {
                        getPrefs().edit().putString(KEY_LAST_AUTO_BACKUP, formatTimestamp("yyyy-MM-dd")).apply();
                        notifyJs("onBackupResult", "backup_ok", saved);
                        return;
                    }
                } catch (Exception ignored) {
                }
                runOnUiThread(() -> {
                    try {
                        isExternalPickerOpen = true;
                        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.setType("application/octet-stream");
                        intent.putExtra(Intent.EXTRA_TITLE, fileName);
                        startActivityForResult(intent, REQ_CREATE_BACKUP);
                    } catch (Exception e) {
                        isExternalPickerOpen = false;
                        notifyJs("onBackupResult", "error", "تعذر فتح نافذة الحفظ");
                    }
                });
            }).start();
        }

        @JavascriptInterface
        public void autoBackupIfNeeded() {
            new Thread(() -> {
                String today = formatTimestamp("yyyy-MM-dd");
                String last = getPrefs().getString(KEY_LAST_AUTO_BACKUP, "");
                if (today.equals(last)) return;
                try {
                    String fileName = "mosleh_auto_" + today + ".db";
                    String saved = writeDbToSavedFolder(fileName);
                    if (saved != null) {
                        getPrefs().edit().putString(KEY_LAST_AUTO_BACKUP, today).apply();
                        notifyJs("onBackupResult", "auto_ok", saved);
                    }
                } catch (Exception ignored) {
                }
            }).start();
        }

        @JavascriptInterface
        public void restoreDatabase() {
            runOnUiThread(() -> {
                try {
                    isExternalPickerOpen = true;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    startActivityForResult(intent, REQ_RESTORE_BACKUP);
                } catch (Exception e) {
                    isExternalPickerOpen = false;
                    notifyJs("onBackupResult", "error", "تعذر فتح نافذة اختيار الملف");
                }
            });
        }

        @JavascriptInterface
        public void printHtml(String html, String jobName) {
            runOnUiThread(() -> {
                try {
                    WebView printWebView = new WebView(MainActivity.this);
                    printWebView.getSettings().setJavaScriptEnabled(false);
                    printWebView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                            if (pm != null) {
                                String safeName = (jobName != null && !jobName.trim().isEmpty()) ? jobName : "MoslehPro";
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeName);
                                pm.print(safeName, adapter, new PrintAttributes.Builder().build());
                            }
                            activePrintWebView = null;
                        }
                    });
                    activePrintWebView = printWebView;
                    printWebView.loadDataWithBaseURL("file:///android_asset/", html != null ? html : "", "text/html", "UTF-8", null);
                } catch (Exception e) {
                    notifyJs("onShareResult", "error", "تعذر تشغيل الطباعة");
                }
            });
        }

        @JavascriptInterface
        public void shareImage(String base64DataUrl, String fileName, String packageName) {
            new Thread(() -> {
                try {
                    String clean = base64DataUrl != null ? base64DataUrl : "";
                    int comma = clean.indexOf(',');
                    if (comma >= 0) clean = clean.substring(comma + 1);
                    byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                    String safeName = (fileName != null && !fileName.trim().isEmpty())
                            ? fileName : ("mosleh_" + formatTimestamp("yyyyMMdd_HHmmss") + ".png");
                    if (!safeName.endsWith(".png")) safeName += ".png";

                    Uri imageUri = null;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/MoslehPro");
                        ContentResolver resolver = getContentResolver();
                        imageUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                        if (imageUri != null) {
                            try (OutputStream out = resolver.openOutputStream(imageUri)) {
                                if (out != null) out.write(bytes);
                            }
                        }
                    } else {
                        String treeStr = getPrefs().getString(KEY_BACKUP_TREE_URI, "");
                        if (treeStr != null && !treeStr.isEmpty()) {
                            Uri treeUri = Uri.parse(treeStr);
                            String docId = DocumentsContract.getTreeDocumentId(treeUri);
                            Uri dirUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                            imageUri = DocumentsContract.createDocument(getContentResolver(), dirUri, "image/png", safeName);
                            if (imageUri != null) {
                                try (OutputStream out = getContentResolver().openOutputStream(imageUri)) {
                                    if (out != null) out.write(bytes);
                                }
                            }
                        }
                    }

                    if (imageUri == null) {
                        notifyJs("onShareResult", "error", "اختر مجلد الحفظ من الإعدادات أولاً لمشاركة الصور");
                        return;
                    }

                    final Uri finalUri = imageUri;
                    runOnUiThread(() -> {
                        try {
                            Intent share = new Intent(Intent.ACTION_SEND);
                            share.setType("image/png");
                            share.putExtra(Intent.EXTRA_STREAM, finalUri);
                            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            if (packageName != null && !packageName.trim().isEmpty()) {
                                share.setPackage(packageName.trim());
                            }
                            startActivity(Intent.createChooser(share, "مشاركة السند كصورة"));
                        } catch (Exception e) {
                            Intent fallback = new Intent(Intent.ACTION_SEND);
                            fallback.setType("image/png");
                            fallback.putExtra(Intent.EXTRA_STREAM, finalUri);
                            fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(fallback, "مشاركة السند كصورة"));
                        }
                    });
                } catch (Exception e) {
                    notifyJs("onShareResult", "error", "تعذر تجهيز الصورة للمشاركة");
                }
            }).start();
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
            shareWhatsAppApp(phone, text, "");
        }

        @JavascriptInterface
        public void shareWhatsAppApp(String phone, String text, String packageName) {
            runOnUiThread(() -> {
                try {
                    String p = normalizePhone(phone);
                    String url = "https://wa.me/" + p + "?text=" + Uri.encode(text != null ? text : "");
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    if (packageName != null && !packageName.trim().isEmpty()) {
                        intent.setPackage(packageName.trim());
                    }
                    startActivity(intent);
                } catch (Exception e) {
                    try {
                        String p = normalizePhone(phone);
                        String url = "https://wa.me/" + p + "?text=" + Uri.encode(text != null ? text : "");
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {
                    }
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
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERM_CONTACTS) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                notifyJs("onContactsPermissionResult", "granted", "");
            } else {
                notifyJs("onContactsPermissionResult", "denied", "");
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();

        if (requestCode == REQ_PICK_CONTACT) {
            String[] projection = {
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
            };
            try (Cursor c = getContentResolver().query(uri, projection, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String name = c.getString(0);
                    String phone = c.getString(1);
                    notifyJs("onContactPicked", name != null ? name : "", phone != null ? phone : "");
                }
            } catch (Exception ignored) {
            }
        } else if (requestCode == REQ_PICK_FOLDER) {
            try {
                final int takeFlags = data.getFlags()
                        & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                getContentResolver().takePersistableUriPermission(uri, takeFlags);
                getPrefs().edit().putString(KEY_BACKUP_TREE_URI, uri.toString()).apply();
                notifyJs("onBackupResult", "folder_ok", new MoslehDbBridge().getBackupFolderName());
            } catch (Exception e) {
                notifyJs("onBackupResult", "error", "تعذر حفظ صلاحية المجلد");
            }
        } else if (requestCode == REQ_CREATE_BACKUP) {
            new Thread(() -> {
                try {
                    writeDbToUri(uri);
                    getPrefs().edit().putString(KEY_LAST_AUTO_BACKUP, formatTimestamp("yyyy-MM-dd")).apply();
                    notifyJs("onBackupResult", "backup_ok", "تم حفظ النسخة الاحتياطية");
                } catch (Exception e) {
                    notifyJs("onBackupResult", "error", "فشل حفظ النسخة الاحتياطية");
                }
            }).start();
        } else if (requestCode == REQ_RESTORE_BACKUP) {
            new Thread(() -> restoreDatabaseFromUri(uri)).start();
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
