package ch.voxelstrike.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Nur der Systeminstaller erhält vorübergehend Lesezugriff auf die geprüfte APK. */
public final class UpdateProvider extends ContentProvider {
    static final String TYPE = "application/vnd.android.package-archive";
    static File file(Context context) { return new File(context.getCacheDir(), "voxel-strike.apk"); }
    static Uri uri(Context context) {
        return Uri.parse("content://" + context.getPackageName() + ".updates/voxel-strike.apk");
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return uri(getContext()).equals(uri) ? TYPE : null; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode) || getType(uri) == null) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        if (getType(uri) == null) return null;
        File apk = file(getContext());
        if (projection == null) projection = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor result = new MatrixCursor(projection);
        MatrixCursor.RowBuilder row = result.newRow();
        for (String col : projection) {
            if (OpenableColumns.DISPLAY_NAME.equals(col)) row.add(apk.getName());
            else if (OpenableColumns.SIZE.equals(col)) row.add(apk.length());
            else row.add(null);
        }
        return result;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String s, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String s, String[] args) { throw new UnsupportedOperationException(); }
}
