use declare_check::{Budget, Input, check, output, sample};
use std::io::{Read, Write};
use std::path::Path;
use std::process::ExitCode;

const HELP: &str = "declare-check: shows what is easy to miss in an AI skill before you install it

Usage: declare-check [--json] [--all] PATH...
       declare-check [--json] [--all] -          read one text or ZIP from standard input
       declare-check [--json] [--all] --sample   check a harmless built-in sample

PATH is a file, a ZIP or a folder. Nothing in it is run, and nothing is sent or fetched.

  --all     also list every place of the common kinds
  --json    print the full report as JSON

Exit codes: 0 nothing to look at first, 1 something to look at first,
            3 nothing found, but all or part of the content was not read, 2 wrong use or unreadable path.
Code 0 does not mean that the files are safe.";

const FILES: usize = 9_000;
const TOTAL: u64 = 90 << 20;
const ONE: u64 = 64 << 20;

struct Walk {
    out: Vec<Input>,
    total: u64,
    /// Files over the limit are counted, not opened.
    over: usize,
    over_name: String,
}

impl Walk {
    fn skip(&mut self, name: String, why: &'static str) {
        self.out.push(Input { name, data: vec![], skipped: Some(why), times: 1 });
    }

    fn add(&mut self, path: &Path, name: String, depth: usize) {
        let Ok(meta) = std::fs::symlink_metadata(path) else {
            return self.skip(name, "Could not be read from the disk");
        };
        if self.out.len() >= FILES && !meta.is_dir() {
            if self.over == 0 {
                self.over_name = name;
            }
            self.over += 1;
        } else if meta.file_type().is_symlink() {
            self.skip(name, "Links to other places on the disk were not followed");
        } else if meta.is_dir() {
            if depth > 40 {
                return self.skip(name, "Folders nested too deeply were not opened");
            }
            let Ok(dir) = std::fs::read_dir(path) else {
                return self.skip(name, "Could not be read from the disk");
            };
            let mut items = Vec::new();
            for e in dir {
                match e {
                    Ok(e) => items.push(e.path()),
                    Err(_) => self.skip(format!("{name}/(unnamed)"), "Could not be read from the disk"),
                }
            }
            items.sort();
            for p in items {
                let leaf = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
                self.add(&p, format!("{name}/{leaf}"), depth + 1);
            }
        } else if !meta.is_file() {
            self.skip(name, "Not an ordinary file; not opened");
        } else if meta.len() > ONE || self.total + meta.len() > TOTAL {
            self.skip(name, "Not read: too large for one check");
        } else {
            match std::fs::read(path) {
                Ok(data) => {
                    self.total += data.len() as u64;
                    self.out.push(Input { name, data, skipped: None, times: 1 });
                }
                Err(_) => self.skip(name, "Could not be read from the disk"),
            }
        }
    }
}

fn main() -> ExitCode {
    let (mut json, mut all, mut paths) = (false, false, Vec::new());
    let mut inputs = None;
    for a in std::env::args_os().skip(1) {
        match a.to_str() {
            Some("--json") => json = true,
            Some("--all") => all = true,
            Some("--sample") => inputs = Some(sample::files()),
            Some("-h" | "--help") => {
                println!("{HELP}");
                return ExitCode::SUCCESS;
            }
            Some("-V" | "--version") => {
                println!("declare-check {}", env!("CARGO_PKG_VERSION"));
                return ExitCode::SUCCESS;
            }
            Some(s) if s.starts_with("--") => {
                eprintln!("Unknown option {}\n\n{HELP}", declare_check::text::safe(s));
                return ExitCode::from(2);
            }
            _ => paths.push(a),
        }
    }
    if inputs.is_none() {
        if paths.is_empty() {
            eprintln!("{HELP}");
            return ExitCode::from(2);
        }
        let mut w = Walk { out: vec![], total: 0, over: 0, over_name: String::new() };
        for p in &paths {
            if p == "-" {
                let mut data = Vec::new();
                if std::io::stdin().take(ONE + 1).read_to_end(&mut data).is_err() {
                    eprintln!("Could not read standard input");
                    return ExitCode::from(2);
                }
                if data.len() as u64 > ONE {
                    w.skip("standard input".into(), "Not read: too large for one check");
                } else {
                    w.out.push(Input::new("standard input", data));
                }
                continue;
            }
            let path = Path::new(p);
            if !path.exists() {
                eprintln!("Not found: {}", declare_check::text::safe(&p.to_string_lossy()));
                return ExitCode::from(2);
            }
            // The user named this path, so a link given on the command line is followed.
            let real = std::fs::canonicalize(path).unwrap_or(path.to_path_buf());
            let name = real.file_name().map_or(".".into(), |n| n.to_string_lossy().into_owned());
            w.add(&real, name, 0);
        }
        if w.over > 0 {
            let skipped = Some("Not read: more files than this check takes at once");
            w.out.push(Input { name: w.over_name, data: vec![], skipped, times: w.over });
        }
        inputs = Some(w.out);
    }
    let report = check(inputs.unwrap(), Budget::default());
    let text = if json { output::json(&report, false) + "\n" } else { output::text(&report, all) };
    if std::io::stdout().write_all(text.as_bytes()).is_err() {
        return ExitCode::from(2);
    }
    ExitCode::from(if report.first() > 0 {
        1
    } else if report.incomplete() {
        3
    } else {
        0
    })
}
