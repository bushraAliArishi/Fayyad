# Release scripts (as used for 1.26.0)

Copies of the scripts that built, tested, packed and checked release 1.26.0. They assume the sandbox layout: the work tree at `/home/claude/fayyad-app/work`, delivered files in `/mnt/user-data/outputs`, and the signing key in `work/keystore/`, which is never part of this repository.

- `build_1260_final.sh`: `patch_app.py`, then the friends' build (`SHARE=1`), `pwa_patch.py`, the plain build and the SMS build (`WITH_SMS=1`); stops at the first failure.
- `run_node_suites_1260.sh`: every `tests/*.test.js`, one after the other.
- `run_ui_chain.sh`: the given page suites from `uitests/`, one after the other, with one log per suite and a summary file.
- `pack_fayyad_1260.py`: writes the plain app, the friends' edition and the iPhone zip into the outputs folder after the gates (signer, manifest audit, secret scan, public-folder check). It writes only files named `Fayyad-...` and never deletes or replaces anything. There is no source zip any more, because the source is this repository.
- `pack_sms_1260.py`: the same for the SMS build; it opens its target with mode `xb`, so an existing file stops it.
- `verify_outputs.py`: read-only check of the delivered files against a sha256 baseline.

For the next release, rename the scripts with `git mv`, change the version, versionCode and file names, and keep the gates.
