package app.saveplan.budget;

/**
 * The numbers behind the pictures of the dream board (1.25.0): how big a picture may be, how far to shrink it, how to turn it upright,
 * how to put its transparent parts on white, and how to write the finished JPEG as the text address the page keeps.
 * Plain logic with no Android class in it, so tests/PicMathJavaTest.java runs it on a normal JVM (node tests/pic-java.test.js).
 * PicLoad is the Android part that reads the file and calls these.
 */
final class PicMath {
    /** The longest side of the stored picture, in pixels. */
    static final int SIDE = 512;
    /** The most characters of the text address that the page keeps for one picture (the page refuses more: LIFEC.LIMITS.img in life-core.js). */
    static final int MAX_CHARS = 64000;
    /** A picture with more pixels than this (100 megapixels) is refused before it is opened. */
    static final long MAX_PIXELS = 100000000L;
    /** What every stored picture starts with: a JPEG written as text. */
    static final String PREFIX = "data:image/jpeg;base64,";

    /** The tries, in order: { JPEG quality, size in percent of SIDE }. Each one is smaller than the one before, so the first that fits is the best that fits. */
    private static final int[][] TRIES = {
        { 78, 100 }, { 70, 100 }, { 62, 100 }, { 54, 100 }, { 46, 100 },
        { 62, 85 }, { 54, 85 }, { 46, 85 },
        { 54, 70 }, { 46, 70 }
    };

    private static final String ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    private PicMath() {
    }

    /** True when the file says it has a size and that size is not beyond the limit. */
    static boolean usable(int w, int h) {
        return w > 0 && h > 0 && (long) w * (long) h <= MAX_PIXELS;
    }

    /** How much to shrink while reading (BitmapFactory's inSampleSize): the biggest power of two that still leaves the long side at least SIDE, never below 1. */
    static int sampleSize(int w, int h) {
        int longest = Math.max(w, h);
        int s = 1;
        while (s < 64 && longest / (s * 2) >= SIDE) {
            s *= 2;
        }
        return s;
    }

    /** The size to keep: the long side at most SIDE * percent / 100, the same shape, never bigger than it was, each side at least 1. */
    static int[] fit(int w, int h, int percent) {
        int ww = Math.max(w, 1);
        int hh = Math.max(h, 1);
        int side = Math.max(1, (int) ((long) SIDE * Math.max(percent, 1) / 100));
        int longest = Math.max(ww, hh);
        if (longest <= side) {
            return new int[] { ww, hh };
        }
        int nw = (int) (((long) ww * side + longest / 2) / longest);
        int nh = (int) (((long) hh * side + longest / 2) / longest);
        return new int[] { Math.max(nw, 1), Math.max(nh, 1) };
    }

    static int tries() {
        return TRIES.length;
    }

    /** The JPEG quality of try n (0 when there is no such try). */
    static int quality(int n) {
        return n >= 0 && n < TRIES.length ? TRIES[n][0] : 0;
    }

    /** The size, in percent of SIDE, of try n (0 when there is no such try). */
    static int percent(int n) {
        return n >= 0 && n < TRIES.length ? TRIES[n][1] : 0;
    }

    /** The number of characters of the text address for a JPEG of that many bytes. */
    static int chars(int bytes) {
        return PREFIX.length() + 4 * ((Math.max(bytes, 0) + 2) / 3);
    }

    static boolean fits(int bytes) {
        return bytes > 0 && chars(bytes) <= MAX_CHARS;
    }

    /** The width after an EXIF orientation is applied (the values 5 to 8 turn the picture a quarter). */
    static int orientedWidth(int w, int h, int orientation) {
        return orientation >= 5 && orientation <= 8 ? h : w;
    }

    static int orientedHeight(int w, int h, int orientation) {
        return orientation >= 5 && orientation <= 8 ? w : h;
    }

    /**
     * Turns a picture upright by its EXIF orientation (1 to 8; anything else leaves it as it is). px holds w * h pixels, row by row;
     * the answer is a new array of orientedWidth * orientedHeight pixels. Where a pixel (x, y) goes:
     * 2 mirror left-right, 3 turn 180, 4 mirror top-bottom, 5 mirror along the main diagonal, 6 turn a quarter clockwise,
     * 7 mirror along the other diagonal, 8 turn a quarter anticlockwise.
     */
    static int[] orient(int[] px, int w, int h, int orientation) {
        if (px == null || w < 1 || h < 1 || px.length != w * h) {
            throw new IllegalArgumentException("pixels do not match the size");
        }
        if (orientation < 2 || orientation > 8) {
            return px;
        }
        int ow = orientedWidth(w, h, orientation);
        int[] out = new int[px.length];
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int dx;
                int dy;
                switch (orientation) {
                    case 2:
                        dx = w - 1 - x;
                        dy = y;
                        break;
                    case 3:
                        dx = w - 1 - x;
                        dy = h - 1 - y;
                        break;
                    case 4:
                        dx = x;
                        dy = h - 1 - y;
                        break;
                    case 5:
                        dx = y;
                        dy = x;
                        break;
                    case 6:
                        dx = h - 1 - y;
                        dy = x;
                        break;
                    case 7:
                        dx = h - 1 - y;
                        dy = w - 1 - x;
                        break;
                    default:
                        dx = y;
                        dy = w - 1 - x;
                        break;
                }
                out[dy * ow + dx] = px[y * w + x];
            }
        }
        return out;
    }

    /** Puts every see-through pixel (ARGB) on white and makes it solid, in place: a JPEG has no transparency, and it would turn black. */
    static void flatten(int[] px) {
        for (int i = 0; i < px.length; i++) {
            int p = px[i];
            int a = p >>> 24;
            if (a == 255) {
                continue;
            }
            int r = (((p >> 16) & 255) * a + 255 * (255 - a) + 127) / 255;
            int g = (((p >> 8) & 255) * a + 255 * (255 - a) + 127) / 255;
            int b = ((p & 255) * a + 255 * (255 - a) + 127) / 255;
            px[i] = 0xFF000000 | (r << 16) | (g << 8) | b;
        }
    }

    /** The first len bytes as base64 text (standard letters, = padding, no line breaks). */
    static String base64(byte[] b, int len) {
        if (b == null || len < 0 || len > b.length) {
            throw new IllegalArgumentException("bad length");
        }
        StringBuilder o = new StringBuilder(((len + 2) / 3) * 4);
        int i = 0;
        for (; i + 2 < len; i += 3) {
            int v = ((b[i] & 255) << 16) | ((b[i + 1] & 255) << 8) | (b[i + 2] & 255);
            o.append(ABC.charAt(v >> 18)).append(ABC.charAt((v >> 12) & 63)).append(ABC.charAt((v >> 6) & 63)).append(ABC.charAt(v & 63));
        }
        int rest = len - i;
        if (rest == 1) {
            int v = (b[i] & 255) << 16;
            o.append(ABC.charAt(v >> 18)).append(ABC.charAt((v >> 12) & 63)).append("==");
        } else if (rest == 2) {
            int v = ((b[i] & 255) << 16) | ((b[i + 1] & 255) << 8);
            o.append(ABC.charAt(v >> 18)).append(ABC.charAt((v >> 12) & 63)).append(ABC.charAt((v >> 6) & 63)).append('=');
        }
        return o.toString();
    }

    /** The text address of a JPEG: PREFIX followed by its base64. */
    static String dataUrl(byte[] jpeg, int len) {
        return PREFIX + base64(jpeg, len);
    }
}
