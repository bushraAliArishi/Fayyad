package app.saveplan.budget;

import java.util.Arrays;
import java.util.Base64;

/**
 * Tests for the numbers behind the pictures of the dream board (PicMath), run on a computer: the limits, how far a picture is shrunk while it is read,
 * the size that is kept, the order of the tries, the eight EXIF orientations on a small picture whose pixels are worked out by hand, transparent pixels
 * put on white, and the base64 text against the JDK's own encoder.
 * Run with tests/pic-java.test.js.
 */
public class PicMathJavaTest {
    static int passes;
    static int fails;

    static void ok(boolean c, String m) {
        if (c) {
            passes++;
        } else {
            fails++;
            System.out.println("FAIL " + m);
        }
    }

    static void eq(Object got, Object want, String m) {
        ok(got == null ? want == null : got.equals(want), m + " (got " + got + ", wanted " + want + ")");
    }

    static void same(int[] got, int[] want, String m) {
        ok(Arrays.equals(got, want), m + " (got " + Arrays.toString(got) + ", wanted " + Arrays.toString(want) + ")");
    }

    static void threw(Runnable r, String m) {
        boolean t = false;
        try {
            r.run();
        } catch (IllegalArgumentException e) {
            t = true;
        }
        ok(t, m);
    }

    /** The same numbers every run. */
    static long seed = 12345;

    static int next() {
        seed = (seed * 6364136223846793005L + 1442695040888963407L);
        return (int) (seed >>> 33);
    }

    public static void main(String[] args) {
        limits();
        sizes();
        tries();
        text();
        turning();
        flat();
        base64();
        System.out.println(passes + " passed, " + fails + " failed");
        System.exit(fails == 0 ? 0 : 1);
    }

    static void limits() {
        eq(PicMath.SIDE, 512, "the longest side kept is 512");
        eq(PicMath.MAX_CHARS, 64000, "a picture may be 64000 characters of text");
        eq(PicMath.PREFIX, "data:image/jpeg;base64,", "the prefix is a JPEG data address");
        ok(PicMath.usable(4000, 3000) && PicMath.usable(1, 1) && PicMath.usable(10000, 10000), "a normal photo and exactly 100 megapixels are accepted");
        ok(!PicMath.usable(10001, 10000), "one pixel over 100 megapixels is refused");
        ok(!PicMath.usable(0, 100) && !PicMath.usable(100, 0) && !PicMath.usable(-1, 5) && !PicMath.usable(5, -1), "a picture without a size is refused");
        ok(!PicMath.usable(Integer.MAX_VALUE, Integer.MAX_VALUE) && !PicMath.usable(65535, 65535), "huge sizes are refused and do not overflow");
    }

    static void sizes() {
        eq(PicMath.sampleSize(512, 512), 1, "sampleSize: a picture of the kept size is read whole");
        eq(PicMath.sampleSize(1023, 700), 1, "sampleSize: half of 1023 is below 512, so it is read whole");
        eq(PicMath.sampleSize(1024, 700), 2, "sampleSize: 1024 can be halved once");
        eq(PicMath.sampleSize(4000, 3000), 4, "sampleSize: 12 megapixels are read at a quarter of each side");
        eq(PicMath.sampleSize(3000, 4000), 4, "sampleSize: the same for a standing picture");
        eq(PicMath.sampleSize(12000, 9000), 16, "sampleSize: a very big photo");
        eq(PicMath.sampleSize(100, 100), 1, "sampleSize: a small picture is never shrunk");
        eq(PicMath.sampleSize(1000000, 1), 64, "sampleSize: capped at 64");
        eq(PicMath.sampleSize(0, 0), 1, "sampleSize: no size gives 1");
        boolean prop = true;
        for (int i = 0; i < 2000; i++) {
            int w = 1 + (next() % 9000);
            int h = 1 + (next() % 9000);
            int s = PicMath.sampleSize(w, h);
            int longest = Math.max(w, h);
            boolean power = Integer.bitCount(s) == 1;
            boolean notBelow = s == 1 || longest / s >= PicMath.SIDE;
            boolean maximal = s == 64 || longest / (s * 2) < PicMath.SIDE;
            if (!power || !notBelow || !maximal) {
                prop = false;
            }
        }
        ok(prop, "sampleSize: always a power of two, the long side never drops below 512, and one more halving would");

        same(PicMath.fit(4000, 3000, 100), new int[] { 512, 384 }, "fit: a landscape photo");
        same(PicMath.fit(3000, 4000, 100), new int[] { 384, 512 }, "fit: a standing photo");
        same(PicMath.fit(500, 300, 100), new int[] { 500, 300 }, "fit: a small picture is not made bigger");
        same(PicMath.fit(512, 512, 100), new int[] { 512, 512 }, "fit: exactly the size kept");
        same(PicMath.fit(1000, 1, 100), new int[] { 512, 1 }, "fit: a thin strip keeps one pixel");
        same(PicMath.fit(100000, 1, 100), new int[] { 512, 1 }, "fit: a thinner strip still keeps one pixel");
        same(PicMath.fit(0, 0, 100), new int[] { 1, 1 }, "fit: no size gives 1 by 1");
        same(PicMath.fit(1000, 335, 100), new int[] { 512, 172 }, "fit: the short side is rounded to the nearest pixel (171.52 becomes 172)");
        same(PicMath.fit(335, 1000, 100), new int[] { 172, 512 }, "fit: the same for a standing picture");
        same(PicMath.fit(512, 384, 85), new int[] { 435, 326 }, "fit: 85 percent");
        same(PicMath.fit(512, 384, 70), new int[] { 358, 269 }, "fit: 70 percent");
        boolean shape = true;
        for (int i = 0; i < 2000; i++) {
            int w = 1 + (next() % 8000);
            int h = 1 + (next() % 8000);
            int p = 70 + (next() % 31);
            int[] f = PicMath.fit(w, h, p);
            int side = (int) ((long) PicMath.SIDE * p / 100);
            int longest = Math.max(f[0], f[1]);
            boolean within = longest <= Math.max(side, Math.max(w, h) <= side ? Math.max(w, h) : 1);
            boolean notBigger = f[0] <= w && f[1] <= h;
            boolean atLeastOne = f[0] >= 1 && f[1] >= 1;
            double a = (double) w / h;
            double b = (double) f[0] / f[1];
            boolean shaped = f[0] == 1 || f[1] == 1 || Math.abs(a - b) / a < 0.02 + 1.0 / Math.min(f[0], f[1]);
            if (!within || !notBigger || !atLeastOne || !shaped) {
                shape = false;
            }
        }
        ok(shape, "fit: never bigger than the picture or the limit, never below 1, the shape kept");
    }

    static void tries() {
        eq(PicMath.tries(), 10, "there are ten tries");
        boolean order = true;
        boolean range = true;
        for (int n = 0; n < PicMath.tries(); n++) {
            int q = PicMath.quality(n);
            int p = PicMath.percent(n);
            if (q < 1 || q > 100 || p < 1 || p > 100) {
                range = false;
            }
            if (n > 0) {
                int pq = PicMath.quality(n - 1);
                int pp = PicMath.percent(n - 1);
                boolean smaller = p < pp || (p == pp && q < pq);
                if (!smaller) {
                    order = false;
                }
            }
        }
        ok(range, "every try has a quality and a size between 1 and 100");
        ok(order, "each try is smaller than the one before (a lower size, or the same size at a lower quality)");
        eq(PicMath.percent(0), 100, "the first try keeps the full size");
        eq(PicMath.quality(0), 78, "the first try has the best quality");
        eq(PicMath.quality(-1), 0, "no try before the first");
        eq(PicMath.quality(10), 0, "no try after the last");
        eq(PicMath.percent(-1), 0, "no size before the first");
        eq(PicMath.percent(10), 0, "no size after the last");
    }

    static void text() {
        eq(PicMath.chars(0), 23, "chars: no bytes is just the prefix");
        eq(PicMath.chars(1), 27, "chars: one byte is four characters");
        eq(PicMath.chars(3), 27, "chars: three bytes are four characters");
        eq(PicMath.chars(4), 31, "chars: four bytes are eight characters");
        ok(PicMath.fits(47982) && PicMath.chars(47982) == 63999, "fits: 47982 bytes make 63999 characters and pass");
        ok(!PicMath.fits(47983) && PicMath.chars(47983) == 64003, "fits: 47983 bytes make 64003 characters and do not");
        ok(!PicMath.fits(0) && !PicMath.fits(-5), "fits: nothing is not a picture");
        boolean agree = true;
        for (int n = 0; n < 300; n++) {
            byte[] b = new byte[n];
            if (PicMath.chars(n) != PicMath.PREFIX.length() + Base64.getEncoder().encodeToString(b).length()) {
                agree = false;
            }
        }
        ok(agree, "chars() is exactly the length of the real text for 0 to 299 bytes");
        eq(PicMath.dataUrl(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0 }, 4), "data:image/jpeg;base64,/9j/4A==", "dataUrl: the first bytes of a JPEG read /9j/");
        eq(PicMath.dataUrl(new byte[0], 0), "data:image/jpeg;base64,", "dataUrl: nothing after the prefix for nothing");
    }

    static final int[] PIC = { 1, 2, 3, 4, 5, 6 };   /* 3 wide, 2 high: 1 2 3 / 4 5 6 */

    static void turning() {
        same(PicMath.orient(PIC, 3, 2, 1), PIC, "orient 1: unchanged");
        same(PicMath.orient(PIC, 3, 2, 2), new int[] { 3, 2, 1, 6, 5, 4 }, "orient 2: mirrored left to right");
        same(PicMath.orient(PIC, 3, 2, 3), new int[] { 6, 5, 4, 3, 2, 1 }, "orient 3: turned half way");
        same(PicMath.orient(PIC, 3, 2, 4), new int[] { 4, 5, 6, 1, 2, 3 }, "orient 4: mirrored top to bottom");
        same(PicMath.orient(PIC, 3, 2, 5), new int[] { 1, 4, 2, 5, 3, 6 }, "orient 5: mirrored along the main diagonal (2 wide, 3 high)");
        same(PicMath.orient(PIC, 3, 2, 6), new int[] { 4, 1, 5, 2, 6, 3 }, "orient 6: a quarter clockwise (the top-left pixel goes to the top-right)");
        same(PicMath.orient(PIC, 3, 2, 7), new int[] { 6, 3, 5, 2, 4, 1 }, "orient 7: mirrored along the other diagonal");
        same(PicMath.orient(PIC, 3, 2, 8), new int[] { 3, 6, 2, 5, 1, 4 }, "orient 8: a quarter anticlockwise (the top-right pixel goes to the top-left)");
        same(PicMath.orient(PIC, 3, 2, 0), PIC, "orient 0: not an orientation, unchanged");
        same(PicMath.orient(PIC, 3, 2, 9), PIC, "orient 9: not an orientation, unchanged");
        same(PicMath.orient(PIC, 3, 2, -3), PIC, "orient -3: not an orientation, unchanged");
        ok(PicMath.orient(PIC, 3, 2, 1) == PIC, "orient 1 hands back the same array (nothing to do)");
        same(PicMath.orient(new int[] { 7 }, 1, 1, 6), new int[] { 7 }, "a single pixel turns into itself");
        for (int o = 1; o <= 8; o++) {
            boolean swap = o >= 5;
            eq(PicMath.orientedWidth(3, 2, o), swap ? 2 : 3, "orientedWidth for " + o);
            eq(PicMath.orientedHeight(3, 2, o), swap ? 3 : 2, "orientedHeight for " + o);
        }
        eq(PicMath.orientedWidth(3, 2, 0), 3, "orientedWidth for 0 is the width");
        eq(PicMath.orientedHeight(3, 2, 9), 2, "orientedHeight for 9 is the height");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.orient(new int[5], 3, 2, 6);
            }
        }, "orient: pixels that do not match the size are refused");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.orient(null, 3, 2, 6);
            }
        }, "orient: no pixels are refused");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.orient(new int[0], 0, 0, 6);
            }
        }, "orient: no size is refused");

        /* turning laws on a picture with all different pixels (5 wide, 3 high) */
        int w = 5;
        int h = 3;
        int[] p = new int[w * h];
        for (int i = 0; i < p.length; i++) {
            p[i] = 1000 + i * 7;
        }
        int[] r1 = PicMath.orient(p, w, h, 6);
        int[] r2 = PicMath.orient(r1, h, w, 6);
        int[] r3 = PicMath.orient(r2, w, h, 6);
        int[] r4 = PicMath.orient(r3, h, w, 6);
        same(r2, PicMath.orient(p, w, h, 3), "two quarter turns clockwise are a half turn");
        same(r3, PicMath.orient(p, w, h, 8), "three quarter turns clockwise are one anticlockwise");
        same(r4, p, "four quarter turns clockwise bring the picture back");
        same(PicMath.orient(r1, h, w, 8), p, "a quarter turn clockwise and then anticlockwise bring it back");
        same(PicMath.orient(PicMath.orient(p, w, h, 2), w, h, 2), p, "mirrored twice left to right is the same picture");
        same(PicMath.orient(PicMath.orient(p, w, h, 4), w, h, 4), p, "mirrored twice top to bottom is the same picture");
        same(PicMath.orient(PicMath.orient(p, w, h, 5), h, w, 5), p, "the diagonal mirror twice is the same picture");
        same(PicMath.orient(PicMath.orient(p, w, h, 7), h, w, 7), p, "the other diagonal mirror twice is the same picture");
        same(PicMath.orient(PicMath.orient(p, w, h, 2), w, h, 3), PicMath.orient(p, w, h, 4), "mirrored left to right then half turned is mirrored top to bottom");
        same(PicMath.orient(PicMath.orient(p, w, h, 5), h, w, 3), PicMath.orient(p, w, h, 7), "the diagonal mirror then half turned is the other diagonal mirror");
    }

    static void flat() {
        int[] a = { 0xFF112233, 0x00000000, 0x00ABCDEF, 0x80FF0000, 0xFF000000, 0x01000000 };
        PicMath.flatten(a);
        eq(a[0], 0xFF112233, "flatten: a solid pixel is not touched");
        eq(a[1], 0xFFFFFFFF, "flatten: a see-through black pixel becomes white");
        eq(a[2], 0xFFFFFFFF, "flatten: a fully see-through pixel becomes white whatever its colour");
        eq(a[3], 0xFFFF7F7F, "flatten: a half see-through red pixel becomes light red");
        eq(a[4], 0xFF000000, "flatten: a solid black pixel stays black");
        eq(a[5], 0xFFFEFEFE, "flatten: an almost see-through pixel is almost white");
        int[] r = { 0xC8C89696 };
        PicMath.flatten(r);
        eq(r[0], 0xFFD4ADAD, "flatten: each colour is blended with white and rounded to the nearest value (212, 173, 173)");
        boolean solid = true;
        int[] b = new int[2000];
        for (int i = 0; i < b.length; i++) {
            b[i] = next();
        }
        int[] copy = b.clone();
        PicMath.flatten(b);
        for (int i = 0; i < b.length; i++) {
            if ((b[i] >>> 24) != 255) {
                solid = false;
            }
            if ((copy[i] >>> 24) == 255 && copy[i] != b[i]) {
                solid = false;
            }
        }
        ok(solid, "flatten: every pixel ends solid, and the solid ones are the same as before");
        PicMath.flatten(new int[0]);
        ok(true, "flatten: an empty picture is fine");
    }

    static void base64() {
        String[][] vectors = { { "", "" }, { "f", "Zg==" }, { "fo", "Zm8=" }, { "foo", "Zm9v" }, { "foob", "Zm9vYg==" }, { "fooba", "Zm9vYmE=" }, { "foobar", "Zm9vYmFy" } };
        for (String[] v : vectors) {
            byte[] b = v[0].getBytes(java.nio.charset.StandardCharsets.US_ASCII);
            eq(PicMath.base64(b, b.length), v[1], "base64 of \"" + v[0] + "\" (RFC 4648)");
        }
        boolean agree = true;
        for (int n = 0; n <= 70; n++) {
            byte[] b = new byte[n];
            for (int i = 0; i < n; i++) {
                b[i] = (byte) next();
            }
            if (!PicMath.base64(b, n).equals(Base64.getEncoder().encodeToString(b))) {
                agree = false;
            }
        }
        ok(agree, "base64 agrees with the JDK for 0 to 70 random bytes");
        byte[] big = new byte[100000];
        for (int i = 0; i < big.length; i++) {
            big[i] = (byte) next();
        }
        ok(PicMath.base64(big, big.length).equals(Base64.getEncoder().encodeToString(big)), "base64 agrees with the JDK for 100000 random bytes");
        byte[] all = new byte[256];
        for (int i = 0; i < 256; i++) {
            all[i] = (byte) i;
        }
        ok(PicMath.base64(all, 256).equals(Base64.getEncoder().encodeToString(all)), "base64 agrees with the JDK for every byte value");
        ok(PicMath.base64(big, 10).equals(Base64.getEncoder().encodeToString(Arrays.copyOf(big, 10))), "base64 of the first bytes only uses those bytes");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.base64(new byte[3], 4);
            }
        }, "base64: a length beyond the array is refused");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.base64(null, 0);
            }
        }, "base64: no array is refused");
        threw(new Runnable() {
            @Override
            public void run() {
                PicMath.base64(new byte[3], -1);
            }
        }, "base64: a negative length is refused");
        boolean clean = true;
        String s = PicMath.base64(big, big.length);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (!(c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '+' || c == '/' || c == '=')) {
                clean = false;
            }
        }
        ok(clean && s.length() % 4 == 0 && s.indexOf('\n') < 0, "base64: only the standard letters, a multiple of four, no line breaks");
    }
}
