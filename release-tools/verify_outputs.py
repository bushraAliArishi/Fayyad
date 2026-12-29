#!/usr/bin/env python3
"""Read-only check of the outputs folder against a sha256 baseline (format of `sha256sum`, paths like ./name).
A file counts as unchanged when its hash matches, or when it matches after the platform's provenance block (C2PA) is taken out
of a JPEG (APP11 segment holding 'c2pa') or a PNG ('caBX' chunk). Nothing is written, moved or deleted.
Run:  python3 -I /home/claude/verify_outputs.py /home/claude/fayyad-app/outputs-after-1180.sha256
"""
import hashlib, os, struct, sys

OUT = '/mnt/attach/outputs'


def strip_c2pa(b):
    if b[:2] == b'\xff\xd8':
        i, keep = 2, [b[:2]]
        while i < len(b) and b[i] == 0xFF:
            m = b[i + 1]
            if m == 0xDA:
                keep.append(b[i:]); break
            n = struct.unpack('>H', b[i + 2:i + 4])[0]
            seg = b[i:i + 2 + n]
            if not (m == 0xEB and b'c2pa' in seg[:60]):
                keep.append(seg)
            i += 2 + n
        return b''.join(keep)
    if b[:8] == b'\x89PNG\r\n\x1a\n':
        i, keep = 8, [b[:8]]
        while i < len(b):
            n = struct.unpack('>I', b[i:i + 4])[0]
            if b[i + 4:i + 8] != b'caBX':
                keep.append(b[i:i + 12 + n])
            i += 12 + n
        return b''.join(keep)
    return b


ok = same_after_strip = bad = missing = 0
for line in open(sys.argv[1]):
    line = line.rstrip('\n')
    if not line:
        continue
    want, rel = line.split('  ', 1)
    p = os.path.join(OUT, rel[2:] if rel.startswith('./') else rel)
    if not os.path.isfile(p):
        missing += 1; print('MISSING', rel); continue
    data = open(p, 'rb').read()
    if hashlib.sha256(data).hexdigest() == want:
        ok += 1
    elif hashlib.sha256(strip_c2pa(data)).hexdigest() == want:
        same_after_strip += 1
    else:
        bad += 1; print('CHANGED', rel)
print('baseline entries: %d | identical: %d | identical once the provenance block is removed: %d | changed: %d | missing: %d' % (ok + same_after_strip + bad + missing, ok, same_after_strip, bad, missing))
sys.exit(1 if (bad or missing) else 0)
