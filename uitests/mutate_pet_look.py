#!/usr/bin/env python3
"""Deliberate breakages of the companion's look logic (1.19.0: the cartoon look is the new default): each one must make uitests/pet.ui.test.js fail.

A scratch copy of assets/www is built for each breakage (every file linked, never copied, except the one that is broken), exactly one piece of
the code is broken, and the page test runs against the broken copy. A breakage the test does not notice is reported ALIVE and the script exits 1.

    python3 -I uitests/mutate_pet_look.py            all breakages
    python3 -I uitests/mutate_pet_look.py 3 7        only these numbers
    python3 -I uitests/mutate_pet_look.py --check    only prove that every piece to break is found exactly once

(The test writes its pictures to uitests/shots/, so a run leaves broken-state pictures there: run pet.ui.test.js once more afterwards.)
"""
import sys
sys.path.insert(0, '/home/claude/fayyad-app/uitests')
import mutlib  # noqa: E402

mutlib.UI_TESTS['pet'] = 'pet.ui.test.js'

MUTANTS = [
    ('a stored pixel look that nobody chose is not turned into the cartoon', 'pet.js',
     [("if (typeof st === 'string' && petCan(st, ch) && !(st === 'p' && !v && petCan('l', ch))) return st;", "if (typeof st === 'string' && petCan(st, ch)) return st;")]),
    ('a new install shows pixels, not the cartoon', 'pet.js',
     [("return petCan('l', ch) ? 'l' : (petCan('p', ch) ? 'p' : 'd');", "return petCan('p', ch) ? 'p' : (petCan('l', ch) ? 'l' : 'd');")]),
    ('any truthy v counts as "she chose a look"', 'pet.js',
     [("var v = p.v === 1 ? 1 : 0;", "var v = p.v ? 1 : 0;")]),
    ('visiting a character that cannot be drawn in her look overwrites the stored look', 'pet.js',
     [("st: typeof old.st === 'string' ? old.st : c.st,", "st: c.st,")]),
    ('picking a look does not set v', 'pet.js',
     [("if (patch && typeof patch.st === 'string') p.v = 1;", "")]),
    ('every save sets v, also when she only picked an animal', 'pet.js',
     [("if (patch && typeof patch.st === 'string') p.v = 1;", "p.v = 1;")]),
    ('the tiles draw in her look also for characters that cannot be drawn in it', 'pet.js',
     [("ts = petShown(c.st, x.id, 1);", "ts = c.st;")]),
    ('the nine looks are not set in three rows of three', 'pet.js',
     [("(lk.length === 9 ? ' c3' : '')", "''")]),
    ('the card does not get the cartoon size class', 'pet.js',
     [("var PET_CLS = { l: ' lp', ", "var PET_CLS = { l: '', ")]),
    ('a saved animal is not checked against the registry', 'pet.js',
     [("var ch = (typeof p.ch === 'string' && PET.has(p.ch)) ? p.ch : 'camel';", "var ch = typeof p.ch === 'string' ? p.ch : 'camel';")]),
    ('the registry of characters is a plain object again (constructor, __proto__ ... are "characters")', 'pet-art.js',
     [("var CH = Object.create(null), ORDER = [];", "var CH = {}, ORDER = [];")]),
    ('the cartoon is last in the looks row, not first', 'pet-loop.js',
     [("PET.LOOKS.unshift(['l', 'كرتون']);", "PET.LOOKS.push(['l', 'كرتون']);")]),
    ('the cartoon camel does not breathe', 'pet-loop.js',
     [("(n === 12 ? 'lp-w' : 'pt-breathe')", "(n === 12 ? 'lp-w' : 'lp-still')")]),
    ('the swell of the sea in state 12 is gone', 'pet-loop.js',
     [("'.lp .lp-w{animation:pt-bob 3.6s ease-in-out infinite}'", "'.lp .lp-w{}'")]),
]

if __name__ == '__main__':
    mutlib.run_all(MUTANTS, ['U:pet'], 'petlook')
