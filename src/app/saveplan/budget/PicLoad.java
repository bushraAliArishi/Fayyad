package app.saveplan.budget;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.ExifInterface;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Reads the one picture the person chose for the dream board (1.25.0) and turns it into the small JPEG that the page keeps as text.
 * The steps: check the address is a content address (a picture the picker handed over, never a file path or a web address); read only its size first
 * and refuse a picture of more than 100 megapixels before it is opened; read it again shrunk by a power of two so a big photo never fills the memory;
 * turn it upright by its EXIF orientation; put see-through parts on white; then write a JPEG, trying smaller and smaller until the text is short enough.
 * Writing the JPEG again drops everything the file said about where and when it was taken.
 * The numbers and the pixel work are in PicMath (tested on a computer); this class only holds the Android calls, and it is checked by compiling and by reading, not run by a test.
 * It never touches the network and never writes a file.
 */
final class PicLoad {
    static final String OK = "ok";
    static final String CANCEL = "cancel";
    static final String BAD = "bad";
    static final String BIG = "big";

    /** One of OK, CANCEL, BAD (not a picture, or it cannot be opened) and BIG (too big to shrink into the limit). */
    final String status;
    /** The picture as a data address when the status is OK, otherwise an empty string. */
    final String data;

    private PicLoad(String status, String data) {
        this.status = status;
        this.data = data;
    }

    static PicLoad of(String status) {
        return new PicLoad(status, "");
    }

    static PicLoad load(ContentResolver cr, Uri uri) {
        if (cr == null || uri == null || !"content".equals(uri.getScheme())) {
            SecLog.warn("picture-refused");
            return of(BAD);
        }
        Bitmap decoded = null;
        Bitmap upright = null;
        try {
            int[] size = bounds(cr, uri);
            if (size == null || size[0] <= 0 || size[1] <= 0) {
                return of(BAD);
            }
            if (!PicMath.usable(size[0], size[1])) {
                SecLog.warn("picture-too-many-pixels");
                return of(BIG);
            }
            int orientation = orientation(cr, uri);

            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inSampleSize = PicMath.sampleSize(size[0], size[1]);
            o.inPreferredConfig = Bitmap.Config.ARGB_8888;
            decoded = decode(cr, uri, o);
            if (decoded == null) {
                return of(BAD);
            }

            // shrink to the kept size first, so the pixel work below is on at most 512 x 512 pixels
            int[] fit = PicMath.fit(decoded.getWidth(), decoded.getHeight(), 100);
            Bitmap base = decoded;
            if (fit[0] != decoded.getWidth() || fit[1] != decoded.getHeight()) {
                base = Bitmap.createScaledBitmap(decoded, fit[0], fit[1], true);
                if (base != decoded) {
                    decoded.recycle();
                }
                decoded = null;
            }
            int w = base.getWidth();
            int h = base.getHeight();
            int[] px = new int[w * h];
            base.getPixels(px, 0, w, 0, 0, w, h);
            base.recycle();
            decoded = null;

            px = PicMath.orient(px, w, h, orientation);
            PicMath.flatten(px);
            int ow = PicMath.orientedWidth(w, h, orientation);
            int oh = PicMath.orientedHeight(w, h, orientation);
            upright = Bitmap.createBitmap(px, ow, oh, Bitmap.Config.ARGB_8888);

            for (int n = 0; n < PicMath.tries(); n++) {
                int[] f = PicMath.fit(ow, oh, PicMath.percent(n));
                Bitmap b = upright;
                if (f[0] != ow || f[1] != oh) {
                    b = Bitmap.createScaledBitmap(upright, f[0], f[1], true);
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream(48000);
                boolean written = b.compress(Bitmap.CompressFormat.JPEG, PicMath.quality(n), out);
                if (b != upright) {
                    b.recycle();
                }
                if (written && PicMath.fits(out.size())) {
                    String data = PicMath.dataUrl(out.toByteArray(), out.size());
                    // the page keeps only a JPEG of at most MAX_CHARS characters; do not hand over anything else
                    if (data.length() <= PicMath.MAX_CHARS && data.startsWith(PicMath.PREFIX + "/9j/")) {
                        return new PicLoad(OK, data);
                    }
                    return of(BAD);
                }
            }
            return of(BIG);
        } catch (OutOfMemoryError e) {
            SecLog.warn("picture-out-of-memory");
            return of(BIG);
        } catch (Exception e) {
            SecLog.warn("picture-unreadable");
            return of(BAD);
        } finally {
            if (decoded != null) {
                decoded.recycle();
            }
            if (upright != null) {
                upright.recycle();
            }
        }
    }

    /** The size the file says it has, read without decoding the picture; null when it cannot be opened. */
    private static int[] bounds(ContentResolver cr, Uri uri) throws IOException {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        InputStream in = cr.openInputStream(uri);
        if (in == null) {
            return null;
        }
        try {
            BitmapFactory.decodeStream(in, null, o);
        } finally {
            in.close();
        }
        return new int[] { o.outWidth, o.outHeight };
    }

    /** The EXIF orientation 1 to 8, or 1 when the file has none or the reader fails. */
    private static int orientation(ContentResolver cr, Uri uri) {
        InputStream in = null;
        try {
            in = cr.openInputStream(uri);
            if (in == null) {
                return 1;
            }
            return new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
        } catch (Exception e) {
            return 1;
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException e) {
                    // nothing more to do
                }
            }
        }
    }

    private static Bitmap decode(ContentResolver cr, Uri uri, BitmapFactory.Options o) throws IOException {
        InputStream in = cr.openInputStream(uri);
        if (in == null) {
            return null;
        }
        try {
            return BitmapFactory.decodeStream(in, null, o);
        } finally {
            in.close();
        }
    }
}
