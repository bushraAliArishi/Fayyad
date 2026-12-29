package app.saveplan.budget;

import java.util.regex.Pattern;

/**
 * What the WebView may load. The page is the app's own files, read from the app package (file:///android_asset/www/...), plus small inline
 * data (data: pictures inside the style sheet, blob: for a file the page builds itself). Nothing else: no web address, no other file.
 * Plain Java (no Android classes) so the rules are tested on a computer.
 */
final class PagePolicy {
    /** Only the www folder of the package; letters, digits and . _ - / in the path, then an optional query and fragment. */
    private static final Pattern OWN_FILE = Pattern.compile("^file:///android_asset/www/[A-Za-z0-9_./-]{0,120}(\\?[^#\\s]{0,200})?(#[^\\s]{0,200})?$");

    private PagePolicy() {
    }

    /** True for the app's own files (and nothing that climbs out of the www folder). */
    static boolean isOwnFile(String url) {
        if (url == null || !OWN_FILE.matcher(url).matches()) {
            return false;
        }
        int q = url.indexOf('?'), h = url.indexOf('#');
        int end = url.length();
        if (q >= 0) {
            end = Math.min(end, q);
        }
        if (h >= 0) {
            end = Math.min(end, h);
        }
        String path = url.substring(0, end);
        return !path.contains("..") && path.indexOf("//", "file:///".length()) < 0;
    }

    /** True for a request the WebView may make by itself: an own file, or a small inline resource. */
    static boolean allowsRequest(String url) {
        if (url == null) {
            return false;
        }
        return isOwnFile(url) || url.startsWith("data:") || url.startsWith("blob:") || "about:blank".equals(url);
    }

    /** The scheme of a request, lower case, for the security log (never the address itself). Empty when there is none. */
    static String schemeOf(String url) {
        if (url == null) {
            return "";
        }
        int c = url.indexOf(':');
        if (c <= 0 || c > 12) {
            return "";
        }
        String s = url.substring(0, c).toLowerCase(java.util.Locale.ROOT);
        for (int k = 0; k < s.length(); k++) {
            char ch = s.charAt(k);
            if (!(ch >= 'a' && ch <= 'z') && !(ch >= '0' && ch <= '9') && ch != '+' && ch != '.' && ch != '-') {
                return "";
            }
        }
        return s;
    }
}
