package app.saveplan.budget;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

/** Local on-device database: one key/value table. No server, no account. */
final class Db extends SQLiteOpenHelper {
    Db(Context c) {
        super(c, "saveplan.db", null, 1);
    }

    @Override
    public void onCreate(SQLiteDatabase d) {
        d.execSQL("CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, ts INTEGER NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase d, int oldV, int newV) {
        // version 1 only
    }

    synchronized String get(String k) {
        Cursor c = getReadableDatabase().rawQuery("SELECT v FROM kv WHERE k = ?", new String[] { k });
        try {
            return c.moveToFirst() ? c.getString(0) : null;
        } finally {
            c.close();
        }
    }

    synchronized void set(String k, String v) {
        SQLiteDatabase d = getWritableDatabase();
        if (v == null) {
            d.delete("kv", "k = ?", new String[] { k });
            return;
        }
        ContentValues cv = new ContentValues();
        cv.put("k", k);
        cv.put("v", v);
        cv.put("ts", System.currentTimeMillis());
        d.insertWithOnConflict("kv", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }
}
