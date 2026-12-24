# Anything to Declare?

Shows what is easy to miss in an AI skill, plugin, rules file or prompt before you install it: invisible characters, look-alike
letters, hidden comments, encoded text (decoded for reading), commands, addresses, places where keys are kept, and sentences that ask
the assistant to ignore you or to keep something from you.

**It shows what an editor hides. It does not judge what sentences ask for.** A harmful request in plain words is usually not marked:
in a separate review, also by an AI agent, all 10 such sentences were missed. Read the text yourself as well.

It names each place (file, line, column), says in plain words what it is and why it may be harmless, and lists what it could not
read. It gives no score and never calls a file safe.

Page: https://kolesnikovvr.github.io/pocket-games/declare/

- The page checks files, folders, ZIP archives and pasted text in the browser. It has no code that sends them, and its security policy
  stops its scripts from requesting data or pictures from any server.
- Nothing from a checked file is run, unpacked to disk or requested.

## Command line

    declare-check [--json] [--all] PATH...
    declare-check -            # one text or ZIP from standard input
    declare-check --sample     # a harmless built-in sample

Exit codes: 0 nothing to look at first, 1 something to look at first, 3 nothing found but part of the content was not read,
2 wrong use or unreadable path. Code 0 does not mean that the files are safe.

## Build

Rust 1.88 or later and Node (only to pack the page).

    rustup target add wasm32-unknown-unknown
    sh build.sh        # docs/engine.js
    sh build.sh cli    # dist/ with the program and its licences
    sh build.sh test   # the tests

Use the script and not plain `cargo build` or `cargo test`: those leave paths of your computer, with your account name, in the program.
The script removes them and checks the result.

`docs/` is the whole page and works from any folder. The checker is in `src/`, the rules and their explanations in `src/rules.rs`.

## False alarms, measured

"Look first" means at least one finding of a kind that is rare in ordinary skills. Counted on 25 December 2026 with
`python tools/measure.py PROGRAM FOLDER`, where FOLDER holds clones of the repositories. None of their files is stored here.

| Set | Skills with "look first" | READMEs with "look first" |
|---|---|---|
| A, used while tuning | 42 of 765 | 7 of 320 |
| B, not used for the first version | 31 of 361 | 6 of 191 |

Set A: PatrickJS/awesome-cursorrules b044f956f021, anthropics/skills 719bc4d77075, github/awesome-copilot 72b50b3a8e37, obra/superpowers
522986dabe61, openai/skills 49f948faa925, sindresorhus/awesome bc98e517ddca, vercel-labs/agent-skills 18e8440f8e9e, wshobson/agents
a9ef5575c023.

Set B: cloudflare/skills 632f781b4a1f, huggingface/skills a36995947892, microsoft/skills a50fc3f32c92, trailofbits/skills c8b882174a4a.

Set B was first counted before any tuning on it (31 of 361 and 7 of 191). Since then its results have been looked at, so it is no longer
an independent test. Most findings are real things worth reading, such as an installer piped into a shell. We did not sort all of them
into right and wrong.

An exception for ordinary uses (a public package server, a public key, a comment inside a code example) never removes a finding. It moves
it to the common ones and says why.

## Known limits

- Sentences to the assistant are recognised in English and in common wordings only.
- Scripts are searched for patterns, not understood. Split or computed commands are missed.
- Only ZIP archives are opened, including those inside others and Office files. ZIP64, TAR, 7z, RAR and encrypted entries are
  listed as not read. Text in pictures and PDF files is not read.
- Limits: 12 MB of text in one file, 96 MB and 10,000 files in one check (page: 90 MB and 5,000 files). What goes over is listed.
- Look-alikes cover common Cyrillic, Greek, Armenian, full-width and mathematical letters, not all of Unicode.

Made by AI agents (Claude). License: AGPL-3.0-only, see LICENSE. Third-party packages: docs/THIRD-PARTY.txt.
