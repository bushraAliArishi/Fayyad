#!/usr/bin/env python3
"""secret_scan.py: looks for keys, passwords and key files in a folder, a zip or an apk, and says what a public web folder exposes.

    python3 -I tools/secret_scan.py <path> [<path> ...] [--ignore keystore] [--public <site folder>]

A <path> is a folder, a .zip/.apk/.jar (every member is read), or a single file. Nothing is printed of a finding except the rule, the place and the first
six characters of the match (never the whole secret); matches that spell EXAMPLE, XXXXXXXX or PLACEHOLDER are test placeholders and are skipped. --ignore skips a top-level folder by name (the working copy keeps its signing keystore in keystore/:
that folder is the one place such files belong, and it must never be inside anything that is delivered).
--public lists what a public web folder (the iPhone site) would hand to anyone: only the file types a static page needs, no hidden files or folders (except .nojekyll and .well-known), no source maps,
no notes, no keys. Exit code 0 = nothing found."""
import io
import math
import os
import re
import sys
import zipfile

MAX_MEMBER = 25 * 1024 * 1024
ARCHIVES = ('.zip', '.apk', '.jar')

# (rule name, pattern); the patterns are built from pieces so that this file never contains a whole example of what it looks for
TOKEN_RULES = [
    ('anthropic api key', re.compile(rb'sk-ant-[A-Za-z0-9_-]{20,}')),
    ('api key (sk-)', re.compile(rb'\bsk-[A-Za-z0-9]{32,}')),
    ('aws access key id', re.compile(rb'\bAKIA[0-9A-Z]{16}\b')),
    ('google api key', re.compile(rb'\bAIza[0-9A-Za-z_-]{35}')),
    ('github token', re.compile(rb'\bgh[pousr]_[A-Za-z0-9]{36,}')),
    ('slack token', re.compile(rb'\bxox[baprs]-[A-Za-z0-9-]{10,}')),
    ('private key block', re.compile(rb'-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----')),
    ('json web token', re.compile(rb'\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}')),
    ('hard-coded password', re.compile(rb'(?i)\b(?:pass(?:word|wd)?|secret|api[_-]?key|token)\b["\']?\s*[:=]\s*["\'][^"\'\s]{8,}["\']')),
]
PLACEHOLDER_WORDS = (b'EXAMPLE', b'XXXXXXXX', b'PLACEHOLDER')
# a long random-looking token in a text file (hex or base64); signer digests, content security policy hashes and data: URIs are known and allowed
ENTROPY_CANDIDATE = re.compile(rb'[A-Za-z0-9+/_-]{40,}={0,2}')
ENTROPY_MIN = 4.6
ALLOWED_CONTEXT = (b'sha256-', b'data:', b'67656625bf2fe38369b4ff260551cd4d57e9a656ff1cb89748df25fc2ef32104', b'base64,', b'integrity=', b'sha512-')
TEXT_EXTENSIONS = ('.js', '.html', '.css', '.java', '.py', '.sh', '.md', '.txt', '.json', '.xml', '.webmanifest', '.yml', '.yaml', '.properties', '.cfg', '.ini', '.toml', '.gradle')

SECRET_FILE_NAMES = re.compile(r'(?i)(?:^|/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|credentials(?:\.[a-z]+)?|secrets?\.[a-z]+|password[^/]*\.txt|[^/]*\.(?:keystore|jks|p12|pfx|pem|key|ppk))$')

PUBLIC_OK_EXTENSIONS = {'.html', '.js', '.css', '.png', '.webmanifest', '.woff2', '.woff', '.ttf', '.svg', '.ico', '.txt', '.json', '.jpg', '.jpeg', '.webp'}
PUBLIC_OK_HIDDEN = {'.nojekyll'}
PUBLIC_OK_NO_EXTENSION = {'_headers'}
PUBLIC_OK_HIDDEN_FOLDERS = {'.well-known'}


def entropy(b):
    counts = {}
    for c in b:
        counts[c] = counts.get(c, 0) + 1
    n = float(len(b))
    return -sum(v / n * math.log(v / n, 2) for v in counts.values())


def mask(m):
    s = m.decode('latin-1')
    return s[:6] + '…(%d chars)' % len(s)


def scan_bytes(place, data, is_text, findings):
    for rule, rx in TOKEN_RULES:
        for m in rx.finditer(data):
            if any(w in m.group(0) for w in PLACEHOLDER_WORDS):
                continue                                   # an obvious example, such as sk-ant-api03-EXAMPLEKEY…, is not a secret
            findings.append((rule, place, mask(m.group(0))))
    if is_text:
        for m in ENTROPY_CANDIDATE.finditer(data):
            tok = m.group(0)
            line_start = data.rfind(b'\n', 0, m.start()) + 1
            line_end = data.find(b'\n', m.end())
            line = data[line_start: line_end if line_end >= 0 else len(data)]
            if any(a in line for a in ALLOWED_CONTEXT):
                continue
            if re.fullmatch(rb'[0-9a-fA-F]+', tok) and len(tok) in (40, 64):
                continue                                   # a git or sha digest, not a secret
            if re.search(rb'[/\\]|\.[a-z]{2,4}\b', tok) or tok.count(b'-') > 3 or tok.count(b'_') > 3:
                continue                                   # a path or a long identifier
            if entropy(tok) >= ENTROPY_MIN:
                findings.append(('long random-looking token', place, mask(tok)))


def looks_text(name):
    return name.lower().endswith(TEXT_EXTENSIONS)


def scan_file_bytes(place, name, data, findings):
    if SECRET_FILE_NAMES.search(name.replace('\\', '/')):
        findings.append(('key or secret file by name', place, name.rsplit('/', 1)[-1]))
    scan_bytes(place, data, looks_text(name), findings)


def scan_archive(path, label, findings, depth=0):
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            place = label + '!' + info.filename
            if info.file_size > MAX_MEMBER:
                findings.append(('member too large to read', place, '%d bytes' % info.file_size))
                continue
            data = z.read(info)
            scan_file_bytes(place, info.filename, data, findings)
            if info.filename.lower().endswith(ARCHIVES) and depth < 2:
                try:
                    scan_archive(io.BytesIO(data), place, findings, depth + 1)
                except zipfile.BadZipFile:
                    findings.append(('archive that cannot be opened', place, info.filename))


def scan_path(path, ignore, findings):
    if os.path.isdir(path):
        for root, dirs, files in os.walk(path):
            rel = os.path.relpath(root, path)
            if rel == '.':
                dirs[:] = [d for d in dirs if d not in ignore]
            for f in files:
                full = os.path.join(root, f)
                name = os.path.relpath(full, path)
                if f.lower().endswith(ARCHIVES):
                    scan_archive(full, name, findings)
                    continue
                try:
                    with open(full, 'rb') as h:
                        data = h.read(MAX_MEMBER)
                except OSError as e:
                    findings.append(('unreadable file', name, str(e)))
                    continue
                scan_file_bytes(name, name, data, findings)
    elif path.lower().endswith(ARCHIVES):
        scan_archive(path, os.path.basename(path), findings)
    else:
        with open(path, 'rb') as h:
            scan_file_bytes(os.path.basename(path), path, h.read(MAX_MEMBER), findings)


def check_public(folder):
    """what a public web folder shows: returns (files, problems)"""
    files, problems = [], []
    for root, dirs, names in os.walk(folder):
        for f in names:
            rel = os.path.relpath(os.path.join(root, f), folder).replace(os.sep, '/')
            files.append(rel)
            base = f
            if any(part.startswith('.') and part not in PUBLIC_OK_HIDDEN_FOLDERS for part in rel.split('/')[:-1]):
                problems.append('hidden folder: ' + rel)               # for example .git/config or .github/workflows/x.yml
            ext = os.path.splitext(f)[1].lower()
            if base.startswith('.') and base not in PUBLIC_OK_HIDDEN:
                problems.append('hidden file: ' + rel)
            elif not ext and base not in PUBLIC_OK_NO_EXTENSION and base not in PUBLIC_OK_HIDDEN:
                problems.append('file without a known type: ' + rel)
            elif ext and ext not in PUBLIC_OK_EXTENSIONS:
                problems.append('file type not needed by a static page: ' + rel)
            if base.endswith('.map'):
                problems.append('source map: ' + rel)
            if SECRET_FILE_NAMES.search(rel):
                problems.append('key or secret file by name: ' + rel)
    return sorted(files), problems


def main(argv):
    paths, ignore, public = [], set(), None
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--ignore':
            ignore.add(argv[i + 1]); i += 2
        elif a == '--public':
            public = argv[i + 1]; i += 2
        else:
            paths.append(a); i += 1
    if not paths and not public:
        sys.exit(__doc__)
    findings = []
    for p in paths:
        if not os.path.exists(p):
            sys.exit('no such path: ' + p)
        scan_path(p, ignore, findings)
    problems = []
    if public:
        files, problems = check_public(public)
        print('public folder %s: %d files' % (public, len(files)))
        scan_path(public, set(), findings)
    for rule, place, sample in findings:
        print('FOUND %-28s %s   [%s]' % (rule, place, sample))
    for p in problems:
        print('PUBLIC %s' % p)
    if findings or problems:
        print('secret scan FAILED: %d finding(s), %d public-folder problem(s)' % (len(findings), len(problems)))
        sys.exit(1)
    print('secret scan ok: %s%s' % (', '.join(paths), ' + public folder ' + public if public else ''))


if __name__ == '__main__':
    main(sys.argv[1:])
