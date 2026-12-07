# Tests

Run from the repo root with Node 22 or later:

    node --test "tests/*.test.mjs"

No dependencies. **Machinery** tests run always, against invented packs in `fixtures/` whose wording is made up. **Transcription** tests check a real pack against the printed book and skip unless the private data is present (`BR_DATA`, or a sibling `blade-runner-rpg` clone). A skipped run is not a pass: if you have changed a pack, run them.

`private-data.test.mjs` is the guard that keeps rulebook data out of this repository. Add new formats to its `BOOK_FORMATS`.
