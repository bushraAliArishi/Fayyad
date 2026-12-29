#!/usr/bin/env python3
"""csp.py: the content security policy of the page. It is written into the page itself (a meta tag) and the page is checked against it.

Why: the page builds screens from strings. If one value from outside (a backup file, a downloaded holiday name, a shared message) ever reached the
screen unescaped, the browser would run it. The policy is the second lock: only the page's own script files and its ONE inline script (named by its hash)
may run, nothing is loaded from the web, and nothing can be sent anywhere. The first lock is escaping every value (esc()).

    seal(index_path, kind)   writes the policy as the first thing in <head> (an old one is replaced), after checking the page. kind is 'app' or 'pwa'.
    header_value(kind, hashes) the same policy as an HTTP header value for a host that can send headers (it adds frame-ancestors, which a meta tag cannot carry)
    python3 -I tools/csp.py check <index.html> [app|pwa]      checks a built page without changing it (exit 1 on a problem)

What is checked, and the build stops if it fails:
  - every <script> is a file of the page (a relative src) or the one inline script with no attributes; each inline script is hashed;
  - no inline event handler (onclick=, onerror=, ...) and no javascript: address in the markup;
  - no src= / href= / url() / @import that points to the web (the page loads nothing from outside, so connect-src, img-src and font-src can be closed);
  - no <iframe>, <object>, <embed>, <base>, <form>.
"""
import base64, hashlib, os, re, sys

SCRIPT_RE = re.compile(r'<script(\s[^>]*)?>(.*?)</script>', re.S | re.I)
STYLE_RE = re.compile(r'<style[^>]*>.*?</style>', re.S | re.I)
META_RE = re.compile(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', re.I)


def _hash(text):
    # the browser's HTML parser turns CRLF and CR into LF before it hashes the script text
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode('ascii') + "'"


def inline_hashes(html):
    """The hashes of the inline scripts (the ones with no src), in page order."""
    out = []
    for m in SCRIPT_RE.finditer(html):
        if 'src=' not in (m.group(1) or '').lower():
            out.append(_hash(m.group(2)))
    return out


def policy(kind, hashes):
    if kind not in ('app', 'pwa'):
        raise ValueError(kind)
    web = kind == 'pwa'
    parts = [
        "default-src 'none'",
        "script-src 'self' " + ' '.join(hashes),
        "style-src 'self' 'unsafe-inline'",            # the page sets style="" on many elements; style cannot run code
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'none'",                           # the page never talks to the network itself (the phone does it, see Bridge.java)
        "media-src 'none'",
        "object-src 'none'",
        "frame-src 'none'",
        "worker-src " + ("'self'" if web else "'none'"),  # only the iPhone edition has a service worker
        "manifest-src " + ("'self'" if web else "'none'"),
        "base-uri 'none'",
        "form-action 'none'",
    ]
    return '; '.join(parts)


def header_value(kind, hashes):
    return policy(kind, hashes) + "; frame-ancestors 'none'"


def problems(html, folder=None):
    """A list of things in the page that the policy would break or that would make it pointless."""
    bad = []
    markup = STYLE_RE.sub('', SCRIPT_RE.sub('', html))
    for m in SCRIPT_RE.finditer(html):
        attrs = (m.group(1) or '')
        src = re.search(r'src\s*=\s*"([^"]*)"', attrs, re.I)
        if src:
            if re.match(r'^(?:[a-z][a-z0-9+.-]*:|//)', src.group(1), re.I):
                bad.append('a script is loaded from outside the page: ' + src.group(1))
        elif attrs.strip():
            bad.append('an inline script has attributes (it cannot be named by a hash alone): ' + attrs.strip())
    for m in re.finditer(r'<[a-z][^>]*\s(on[a-z]+)\s*=', markup, re.I):
        bad.append('an inline event handler: ' + m.group(1))
    if re.search(r'(?:href|src|action|formaction)\s*=\s*["\']?\s*javascript:', markup, re.I):
        bad.append('a javascript: address in the markup')
    for m in re.finditer(r'\b(?:src|href)\s*=\s*["\']?\s*((?:https?:)?//[^"\'\s>]*)', markup, re.I):
        bad.append('an address on the web in the markup: ' + m.group(1)[:80])
    for tag in ('iframe', 'object', 'embed', 'base', 'form'):
        if re.search(r'<' + tag + r'[\s>]', markup, re.I):
            bad.append('a <' + tag + '> tag')
    if folder:
        for f in sorted(os.listdir(folder)):
            if f.endswith('.css'):
                css = open(os.path.join(folder, f), encoding='utf-8').read()
                if re.search(r'@import', css) or re.search(r'url\(\s*["\']?\s*(?:https?:)?//', css, re.I):
                    bad.append(f + ': a style sheet that loads from the web')
    code = [m.group(2) for m in SCRIPT_RE.finditer(html) if 'src=' not in (m.group(1) or '').lower()]
    if folder:
        for f in sorted(os.listdir(folder)):
            if f.endswith('.js'):
                code.append(open(os.path.join(folder, f), encoding='utf-8').read())
    for c in code:
        for m in re.finditer(r'<[a-zA-Z][^<>]{0,300}?\son(?:click|error|load|focus|blur|change|input|submit|mouse[a-z]+|key[a-z]+|touch[a-z]+|pointer[a-z]+)\s*=\s*[\\"\']', c):
            bad.append('an inline event handler inside a script string: ' + m.group(0)[:80].replace('\n', ' '))
            break
    inline_css = ''.join(STYLE_RE.findall(html))
    if re.search(r'@import', inline_css) or re.search(r'url\(\s*["\']?\s*(?:https?:)?//', inline_css, re.I):
        bad.append('the inline style loads from the web')
    return bad


def seal(path, kind):
    html = open(path, encoding='utf-8').read()
    html = META_RE.sub('', html)
    bad = problems(html, os.path.dirname(path))
    if bad:
        raise SystemExit('csp: the page cannot be sealed:\n  ' + '\n  '.join(bad))
    hashes = inline_hashes(html)
    if len(hashes) != 1:
        raise SystemExit('csp: expected exactly one inline script, found %d' % len(hashes))
    tag = '<meta http-equiv="Content-Security-Policy" content="%s">\n' % policy(kind, hashes)
    head = re.search(r'<head[^>]*>', html, re.I)
    if not head:
        raise SystemExit('csp: no <head>')
    charset = re.search(r'<meta charset="[^"]*">\s*', html[head.end():head.end() + 200], re.I)
    at = head.end() + (charset.end() if charset else 0)
    html = html[:at] + ('\n' if not charset else '') + tag + html[at:]
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(html)
    return hashes


def check(path, kind='app'):
    """Raises SystemExit with the reason when the page's policy is missing, out of date or the page breaks it."""
    html = open(path, encoding='utf-8').read()
    m = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', html, re.I)
    if not m:
        raise SystemExit('csp: no policy in ' + path)
    plain = META_RE.sub('', html)
    want = policy(kind, inline_hashes(plain))
    if m.group(1) != want:
        raise SystemExit('csp: the policy in %s is out of date (the inline script changed after sealing)' % path)
    at = html.index(m.group(0))
    firsts = [i for i in (html.lower().find('<script'), html.lower().find('<style'), html.lower().find('<link')) if i >= 0]
    if firsts and at > min(firsts):
        raise SystemExit('csp: the policy must come before every script, style and link')
    bad = problems(plain, os.path.dirname(path))
    if bad:
        raise SystemExit('csp: ' + '; '.join(bad))
    return True


if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == 'check':
        check(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'app')
        print('csp ok:', sys.argv[2])
    else:
        sys.exit(__doc__)
