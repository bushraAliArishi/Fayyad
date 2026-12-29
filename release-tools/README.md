# Release scripts (as used for 1.25.0)

Copies of the scripts that built, tested, packed and checked release 1.25.0. They assume the sandbox layout: the work tree at `/home/claude/fayyad-app/work`, delivered files in `/mnt/user-data/outputs`, and the signing key in `work/keystore/`, which is never part of this repository.

- `build_1250_final.sh`: `patch_app.py`, then the friends' build (`SHARE=1`), `pwa_patch.py`, the plain build and the SMS build (`WITH_SMS=1`); stops at the first failure.
- `run_node_suites_1250.sh`: every `tests/*.test.js`, one after the other.
- `run_ui_chain.sh`: the given page suites from `uitests/`, one after the other, with one log per suite and a summary file.
- `pack_fayyad_1250.py`, `pack_sms_1250.py`: write the delivered files under new names after the gates (manifest audit, secret scan, signature check). They open the target with mode `xb`, so nothing already delivered is overwritten.
- `verify_outputs.py`: read-only check of the delivered files against a sha256 baseline.

For the next release, copy the scripts, change the version, versionCode and file names, and keep the gates.
