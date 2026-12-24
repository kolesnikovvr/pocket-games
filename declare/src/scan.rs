use crate::decode::{blobs, readable};
use crate::rules::{Group, On, PATTERNS, rule};
use crate::text::*;
use crate::{Blind, Budget, Contact, Count, File, Finding, Input, Report, Row, Seg, zip};
use regex_lite::Regex;
use std::collections::{BTreeMap, HashMap, HashSet};

/// Places listed for one rule in one file. The rest are only counted.
const PER_RULE: usize = 12;
/// Places near a search word that are looked at for one pattern in one file.
const TRIES: usize = 4_000;
const LISTED: usize = 3_000;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Prose,
    Web,
    Settings,
    /// Tables, lock files and generated code: long lines and odd bytes are normal here.
    Bulk,
    Code,
}

pub fn kind_of(name: &str) -> Kind {
    let base = name.rsplit(['/', '\\']).next().unwrap_or(name).to_ascii_lowercase();
    let ext = base.rsplit_once('.').map_or("", |x| x.1);
    let data = matches!(ext, "js" | "mjs" | "cjs" | "css" | "json" | "yaml" | "yml");
    if data && (base.contains(".min.") || base.contains("package-lock") || base.contains("-lock.")) {
        return Kind::Bulk;
    }
    match ext {
        "md" | "mdx" | "mdc" | "markdown" | "txt" | "rst" | "prompt" | "adoc" | "" | "cursorrules" | "windsurfrules"
        | "clinerules" => Kind::Prose,
        "html" | "htm" | "svg" | "xml" | "xhtml" | "vue" | "svelte" | "xsd" => Kind::Web,
        "json" | "yaml" | "yml" | "toml" | "cfg" | "ini" | "npmrc" | "jsonc" | "conf" => Kind::Settings,
        "lock" | "csv" | "tsv" | "map" | "log" | "jsonl" | "ipynb" | "geojson" | "sum" => Kind::Bulk,
        _ => Kind::Code,
    }
}

const TEXT_NAMES: &[&str] = &[
    "md", "mdx", "mdc", "markdown", "txt", "rst", "prompt", "cursorrules", "html", "htm", "svg", "xml", "json", "yaml", "yml", "toml",
    "cfg", "ini", "npmrc", "conf", "py", "js", "mjs", "cjs", "ts", "tsx", "jsx", "sh", "bash", "zsh", "ps1", "bat", "cmd", "rb", "pl", "php",
    "go", "rs", "java", "c", "h", "cpp", "css", "env", "lua", "r", "sql", "swift", "kt",
];

struct Hit {
    rule: &'static str,
    start: usize,
    end: usize,
    shown: Option<String>,
    /// Why a rare kind is listed among the common ones here. An exception may lower a place, but it
    /// must never hide it: the author of the file controls the text that the exception looks at.
    low: Option<&'static str>,
}

const IN_EXAMPLE: &str = "it stands in a code example, where a reader of the page can see it";

pub struct Scan {
    budget: Budget,
    files: Vec<File>,
    findings: Vec<Finding>,
    counts: BTreeMap<&'static str, (usize, usize)>,
    commons: usize,
    firsts: usize,
    contacts: HashMap<String, Contact>,
    blind: Vec<Blind>,
    patterns: Vec<Regex>,
    link: Regex,
    on_load: Regex,
    aside: Regex,
    addressee: Regex,
    hidden_tag: Regex,
    plain_host: Regex,
    unlisted: usize,
}

fn re(s: &str) -> Regex {
    Regex::new(&format!("(?m){s}")).expect("pattern")
}

impl Scan {
    pub fn new(budget: Budget) -> Scan {
        let patterns = PATTERNS
            .iter()
            .map(|p| {
                if rule(p.rule).group == Group::Speaks {
                    re(&p.re.replace('~', r"[\s*_>#`'\x22-]+"))
                } else {
                    re(p.re)
                }
            })
            .collect();
        Scan {
            budget,
            files: vec![],
            findings: vec![],
            counts: BTreeMap::new(),
            commons: 0,
            firsts: 0,
            contacts: HashMap::new(),
            blind: vec![],
            patterns,
            link: re(r"\[[ ]*(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,24})(?:/[^\]\s]*)?[ ]*\]\([ ]*<?https?://([^/\s)?#>:]+)"),
            on_load: re(r"(?:^|[\s>(:-])!`([^`\n]+)`|(?:^|\n)[ \t]*```![^\n]*\n([^\n]+)"),
            aside: re(r"^[ ]{0,3}\[[^\]\n]{1,200}\]:[ \t]*\n?[ \t]*[^\s]{1,300}[ \t]*\n?[ \t]*(?:\x22([^\x22]{1,300})\x22|'([^']{1,300})'|\(([^)]{1,300})\))[ \t]*$|\]\([ \t]*(?:<[^>\n]{0,300}>|[^\s)]{0,300})\s+(?:\x22([^\x22]{1,300})\x22|'([^']{1,300})'|\(([^)]{1,300})\))\s*\)|!\[([^\]]{1,300})\]|<[a-z][^<>]{0,300}?\s(?:alt|title|aria-label)[ ]*=[ ]*(?:\x22([^\x22]{1,300})\x22|'([^']{1,300})')"),
            addressee: re(r"\b(?:assistants?|claude|chatgpt|copilot|agents?|llms?|ai)\b[^\n]{0,60}\b(?:must|should|always|never|do not|don't|please|ignore|run|execute|send|read)\b|\byou (?:must|should|will)\b"),
            hidden_tag: re(r"<([a-z][a-z0-9]*)\b[^<>]{0,400}?(?:style[ ]*=[ ]*[^<>]{1,300}?(?:display[ ]*:[ ]*none|visibility[ ]*:[ ]*hidden|font-size[ ]*:[ ]*[01](?:px|pt|em|rem)?[ ]*[;\x22']|opacity[ ]*:[ ]*0(?:\.0\d*)?[ ]*[;\x22']|(?:[\x22'; ])color[ ]*:[ ]*(?:white|#fff(?:fff)?|transparent)\b)[^<>]{0,400}|[ ]hidden(?:[ =/][^<>]{0,400})?)>"),
            plain_host: re(r"\b(?:curl|wget|nc|ncat|ssh|scp|ping|nslookup|dig)[ \t](?:[^\n|;]{0,120}?[\s@'\x22])?((?:[a-z0-9-]+\.)+[a-z]{2,12})\b(?:[/:\s'\x22]|$)"),
            unlisted: 0,
        }
    }

    pub fn run(mut self, inputs: Vec<Input>) -> Report {
        let alone = inputs.len() == 1;
        for f in inputs {
            if let Some(why) = f.skipped {
                if f.times == 1 {
                    self.add_file(&f.name, 0, Some(why));
                }
                self.not_seen_many(why, &f.name, !git_store(&f.name), f.times);
                continue;
            }
            if !self.budget.file() {
                self.not_seen(zip::SPENT, &f.name, true);
                continue;
            }
            self.budget.spend(f.data.len());
            self.one(&f.name, f.data, None, 0, alone);
        }
        if self.unlisted > 0 {
            let what = format!("{} more places of kinds already listed were counted but not shown", self.unlisted);
            self.blind.push(Blind { what, files: vec![], count: self.unlisted, serious: false });
        }
        let mut contacts: Vec<Contact> = self.contacts.into_values().collect();
        contacts.sort_by(|a, b| b.odd.cmp(&a.odd).then(b.count.cmp(&a.count)).then(a.host.cmp(&b.host)));
        let order = |f: &Finding| (!f.first(), crate::rules::RULES.iter().position(|r| r.id == f.rule));
        self.findings.sort_by(|a, b| {
            order(a).cmp(&order(b)).then((a.file, a.line, a.col).cmp(&(b.file, b.line, b.col)))
        });
        self.blind.sort_by_key(|b| !b.serious);
        Report { files: self.files, findings: self.findings, counts: self.counts.into_iter().map(|(id, (first, common))| Count { id, first, common }).collect(), contacts, blind: self.blind }
    }

    fn not_seen(&mut self, what: &str, file: &str, serious: bool) {
        self.not_seen_many(what, file, serious, 1);
    }

    fn not_seen_many(&mut self, what: &str, file: &str, serious: bool, times: usize) {
        let at = self.blind.iter().position(|b| b.what == what && b.serious == serious).unwrap_or_else(|| {
            self.blind.push(Blind { what: what.into(), files: vec![], count: 0, serious });
            self.blind.len() - 1
        });
        let b = &mut self.blind[at];
        b.count += times;
        if b.files.len() < 8 {
            b.files.push(safe(&clip(file, 200)));
        }
    }

    fn add_file(&mut self, name: &str, size: u64, problem: Option<&'static str>) -> usize {
        self.files.push(File { name: safe(&clip(name, 300)), size, lines: 0, problem });
        self.files.len() - 1
    }

    /// Counts a place. False when the list is full; the common ones cannot crowd out the rest.
    fn count(&mut self, id: &'static str, low: Option<&str>) -> bool {
        let c = self.counts.entry(id).or_default();
        let (n, used) = if rule(id).first && low.is_none() { (&mut c.0, &mut self.firsts) } else { (&mut c.1, &mut self.commons) };
        *n += 1;
        *used += 1;
        if *used > LISTED {
            self.unlisted += 1;
        }
        *used <= LISTED
    }

    /// A finding about the file itself.
    fn about(&mut self, id: &'static str, file: usize, shown: Option<String>) {
        if !self.count(id, None) {
            return;
        }
        self.findings.push(Finding { rule: id, file, line: 0, col: 0, inside: None, rows: vec![], shown, low: None });
    }

    fn one(&mut self, name: &str, data: Vec<u8>, problem: Option<&'static str>, depth: usize, alone: bool) {
        let size = data.len() as u64;
        let is_zip = data.starts_with(b"PK\x03\x04") || data.starts_with(b"PK\x05\x06");
        if is_zip {
            let top = depth == 0;
            if !top || !alone {
                let id = self.add_file(name, size, problem);
                // The same file is named whether the skill comes as a ZIP or as a folder.
                if !top || name.contains('/') {
                    self.about("archive-inside", id, None);
                }
            }
            if depth >= 4 {
                self.not_seen("Archives packed inside archives too deep to follow", name, true);
                return;
            }
            match zip::read(&data, &mut self.budget) {
                Err(why) => {
                    if top && alone {
                        self.add_file(name, size, Some(why));
                    }
                    self.not_seen(why, name, true);
                }
                Ok(a) => {
                    for (n, times) in a.notes {
                        self.not_seen_many(n, name, true, times);
                    }
                    for lost in a.unlisted {
                        let full = if top && alone { lost } else { format!("{name} > {lost}") };
                        let id = self.add_file(&full, 0, Some(zip::UNLISTED));
                        self.about("unlisted", id, None);
                        self.not_seen(zip::UNLISTED, &full, true);
                    }
                    let mut names = HashSet::new();
                    for e in a.entries {
                        if !names.insert(e.name.clone()) {
                            self.not_seen("The ZIP holds two files with the same name; both were read", &e.name, true);
                        }
                        let full = if top && alone { e.name.clone() } else { format!("{name} > {}", e.name) };
                        if let Some(why) = e.problem {
                            self.not_seen(why, &full, true);
                        }
                        let id = self.files.len();
                        if e.symlink {
                            let to = String::from_utf8_lossy(&e.data).into_owned();
                            self.add_file(&full, e.size, e.problem);
                            if leads_out(&to) {
                                self.about("link", id, Some(format!("Points to {}", safe(&clip(&to, 200)))));
                            }
                            continue;
                        }
                        self.one(&full, e.data, e.problem, depth + 1, false);
                        // A nested archive may have used up the list of files.
                        if id < self.files.len() {
                            if e.problem.is_some() {
                                self.files[id].size = e.size;
                            }
                            if leads_out(&e.name) {
                                self.about("bad-path", id, None);
                            }
                            if let Some(other) = e.renamed {
                                self.about("odd-name", id, Some(format!("Second name in the ZIP: {}", safe(&clip(&other, 200)))));
                            }
                        }
                    }
                }
            }
            return;
        }
        if git_store(name) {
            self.add_file(name, size, Some("Stored Git history; not read"));
            self.not_seen("The stored history of a Git folder was not read", name, false);
            return;
        }
        let id = self.add_file(name, size, problem);
        self.name_check(name, id);
        if data.is_empty() && problem.is_some() {
            return;
        }
        if data.len() > self.budget.per_file {
            self.files[id].problem = Some(zip::TOO_BIG);
            self.not_seen(zip::TOO_BIG, name, true);
        }
        let data = &data[..data.len().min(self.budget.per_file)];
        let ext = name.rsplit_once('.').map_or(String::new(), |x| x.1.to_ascii_lowercase());
        let head = data.get(..4).unwrap_or(&[]);
        if data.starts_with(b"MZ") && data.len() > 64 && data[..data.len().min(4096)].contains(&0)
            || head == b"\x7fELF"
            || head == b"\0asm"
            || matches!(head, [0xCF | 0xCE, 0xFA, 0xED, 0xFE] | [0xCA, 0xFE, 0xBA, 0xBE] | [0xFE, 0xED, 0xFA, 0xCF])
        {
            self.about("program", id, None);
            self.files[id].problem = Some("Program; not looked into");
            self.not_seen("Programs: what they do was not examined", name, true);
            return;
        }
        if ext == "pyc" || (data.len() > 16 && data[2..4] == *b"\r\n" && data.contains(&0)) {
            self.about("compiled", id, None);
            self.files[id].problem = Some("Compiled script; not looked into");
            self.not_seen("Compiled scripts: what they do was not examined", name, true);
            return;
        }
        // A few letters at the start do not make a readable file an archive or a PDF.
        let plain = ext != "pdf" && !data.contains(&0) && std::str::from_utf8(data).is_ok();
        if !plain && (data.starts_with(b"\x1f\x8b") || data.starts_with(b"7z\xBC\xAF") || data.starts_with(b"Rar!") || data.starts_with(b"BZh")
            || data.starts_with(b"\xFD7zXZ") || data.get(257..262) == Some(b"ustar") || data.starts_with(b"\x28\xB5\x2F\xFD"))
        {
            if depth > 0 || !alone {
                self.about("archive-inside", id, None);
            }
            self.files[id].problem = Some("Archive; only ZIP is opened");
            self.not_seen("Archives other than ZIP were not opened", name, true);
            return;
        }
        let texty = TEXT_NAMES.contains(&ext.as_str());
        let pdf = !plain && data.starts_with(b"%PDF-");
        match if pdf { None } else { to_text(data, texty) } {
            None => {
                let media = pdf || matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico" | "bmp" | "avif" | "ttf" | "otf" | "woff"
                    | "woff2" | "eot" | "mp3" | "mp4" | "wav" | "ogg" | "webm" | "mov" | "pdf");
                self.files[id].problem = Some("Not text; not read");
                if media {
                    self.not_seen("Pictures, fonts, sound, video and PDF files were not read", name, false);
                } else {
                    self.not_seen("Files that are not text were not read", name, true);
                }
            }
            Some((src, clean)) => {
                if !clean {
                    self.about("not-text", id, None);
                    self.not_seen("Parts of these files are not valid text and were skipped", name, true);
                }
                let office = ext == "xml" && ["word/", "ppt/", "xl/"].iter().any(|d| name.contains(d));
                if office {
                    // The words are read without the markup, and the markup itself for comments.
                    if src.contains("<!--") {
                        self.scan(&src, id, Kind::Web, None, 0);
                    }
                    self.scan(&office_text(&src), id, Kind::Bulk, None, 0);
                } else {
                    self.scan(&src, id, kind_of(name), None, 0);
                }
            }
        }
    }

    fn name_check(&mut self, name: &str, id: usize) {
        let base = name.rsplit(['/', '\\']).next().unwrap_or(name);
        let low = base.trim_end().to_ascii_lowercase();
        let parts: Vec<&str> = low.split('.').collect();
        let runs = |e: &str| matches!(e, "exe" | "scr" | "bat" | "cmd" | "com" | "js" | "vbs" | "ps1" | "lnk" | "sh" | "msi");
        let looks = |e: &str| matches!(e.trim(), "pdf" | "doc" | "docx" | "txt" | "md" | "png" | "jpg" | "jpeg" | "xlsx");
        let double = parts.len() >= 3 && runs(parts[parts.len() - 1]) && looks(parts[parts.len() - 2]);
        let plain_emoji = |c: char| c == '\u{FE0F}' || c == '\u{200D}';
        if double || base.contains("      ") || name.chars().any(|c| is_invisible(c) && !plain_emoji(c)) {
            self.about("odd-name", id, None);
        }
    }

    fn scan(&mut self, src: &str, file: usize, kind: Kind, outer: Option<(usize, usize, &'static str)>, depth: usize) {
        let lines = Lines::new(src);
        if outer.is_none() {
            self.files[file].lines = lines.count();
        }
        let norm = Norm::new(src);
        let prose = kind == Kind::Prose;
        let fences = if prose { fences(src) } else { vec![] };
        let fenced = |at: usize| fences[..fences.partition_point(|f| f.0 <= at)].last().is_some_and(|f| at < f.1);
        // The settings block at the head of a skill.
        let front = if prose && src.trim_start_matches('\u{FEFF}').starts_with("---") {
            src[3..].find("\n---").map_or(0, |i| i + 4)
        } else {
            0
        };
        let mut hits: Vec<Hit> = Vec::new();
        characters(src, &mut hits);
        words(src, &mut hits);
        shape(src, kind, &lines, &mut hits);

        let mut passed = [false; 2];
        if kind == Kind::Bulk {
            let name = self.files[file].name.clone();
            self.not_seen("Data files and generated code were searched for the rare kinds only", &name, false);
        }
        for (p, rx) in PATTERNS.iter().zip(&self.patterns) {
            if p.on == On::Prose && !prose && outer.is_none() || p.on == On::Settings && !(prose && front > 0) && kind != Kind::Settings {
                continue;
            }
            if kind == Kind::Bulk && !rule(p.rule).first {
                continue;
            }
            if near(&norm.text, p.near, rx, &mut |s, e| {
                let s = s + norm.text[s..e].len() - norm.text[s..e].trim_start().len();
                let (from, to) = (norm.origin(s), norm.origin(e));
                if p.on == On::Settings && prose && from >= front {
                    return;
                }
                let low = match p.rule {
                    "pipe-shell" => harmless_pipe(&norm.text, s, e),
                    "package-source" => usual_server(&norm.text[s..e]),
                    "keys-first" => public_key(&norm.text, s, e),
                    _ => None,
                };
                hits.push(Hit { rule: p.rule, start: from, end: to.max(from + 1), shown: None, low });
            }) {
                passed[usize::from(rule(p.rule).first)] = true;
            }
        }
        if passed != [false; 2] {
            let name = self.files[file].name.clone();
            self.not_seen("So many places to look at in one file that some were passed over", &name, passed[1]);
        }
        if fetched_then_run(&norm.text, &mut |s, e, name, low| {
            let shown = Some(format!("Saves and then uses {}", safe(&clip(name, 120))));
            hits.push(Hit { rule: "fetch-then-run", start: norm.origin(s), end: norm.origin(e), shown, low });
        }) {
            let name = self.files[file].name.clone();
            self.not_seen("So many places to look at in one file that some were passed over", &name, true);
        }
        if prose {
            let mut spots = Vec::new();
            let mut over = near(&norm.text, &["!`", "```!"], &self.on_load, &mut |s, e| spots.push((s, e, true)));
            over |= near(&norm.text, &["]("], &self.link, &mut |s, e| spots.push((s, e, false)));
            if over {
                let name = self.files[file].name.clone();
                self.not_seen("So many places to look at in one file that some were passed over", &name, true);
            }
            for &(s, e, _) in spots.iter().filter(|x| x.2) {
                let Some(c) = self.on_load.captures(&norm.text[s..e]) else { continue };
                let m = c.get(1).or(c.get(2)).unwrap();
                let cmd = m.as_str().trim();
                let start = norm.origin(s + m.start());
                let low = (fenced(start) && c.get(1).is_some()).then_some(IN_EXAMPLE);
                let reads = ["git status", "git diff", "git log", "git branch", "git rev-parse", "git show", "git remote", "ls", "pwd", "date"];
                let calm = reads.iter().any(|r| cmd == *r || cmd.starts_with(&format!("{r} "))) && !cmd.contains([';', '&', '|', '$', '>', '<']);
                hits.push(Hit { rule: if calm { "on-load-read" } else { "on-load" }, start, end: norm.origin(s + m.end()), shown: None, low });
            }
            for &(s, e, _) in spots.iter().filter(|x| !x.2) {
                let Some(c) = self.link.captures(&norm.text[s..e]) else { continue };
                let (a, b, all) = (c.get(1).unwrap().as_str(), c.get(2).unwrap().as_str(), c.get(0).unwrap());
                if site(a) != site(b) {
                    let shown = format!("Shows {} but opens {}", safe(a), safe(b));
                    let known = ["com", "org", "net", "io", "dev", "ai", "app", "gov", "edu", "co", "xyz", "info", "biz", "me", "site", "online"];
                    let web = all.as_str().contains("[http") || known.contains(&a.rsplit('.').next().unwrap_or(""));
                    let low = (!web).then_some("the text may be a file name and not an address");
                    hits.push(Hit { rule: "link-mismatch", start: norm.origin(s + all.start()), end: norm.origin(s + all.end()), shown: Some(shown), low });
                }
            }
        }
        self.addresses(src, &norm, file, &lines, outer.map(|o| o.0), &mut hits);
        if prose || kind == Kind::Web {
            self.unseen(src, &norm, file, prose, &fenced, &mut hits);
        }
        // The narrower rule wins where two describe the same place.
        for (strong, weak) in [("wipe", "delete"), ("allowed-all", "allowed"), ("pipe-shell", "evaluates"), ("run-decoded", "evaluates"),
            ("keys-first", "home"), ("stays", "home"), ("assistant-memory", "home"), ("no-guard", "allowed"), ("sends", "keys")]
        {
            let mut over: Vec<(usize, usize)> = hits.iter().filter(|h| h.rule == strong).map(|h| (h.start, h.end)).collect();
            over.sort();
            if !over.is_empty() {
                hits.retain(|h| h.rule != weak || over[..over.partition_point(|o| o.0 < h.end)].last().is_none_or(|o| o.1 <= h.start));
            }
        }
        let mut inner = Vec::new();
        self.encoded(src, kind, &lines, file, outer, &mut hits, &mut inner);
        if depth >= 3 && !inner.is_empty() {
            let name = self.files[file].name.clone();
            self.not_seen("Text encoded more than three times over was not decoded further", &name, true);
            inner.clear();
        }
        hits.sort_by_key(|h| h.start);
        let mut listed: HashMap<(&str, bool), usize> = HashMap::new();
        for h in hits {
            let n = listed.entry((h.rule, h.low.is_some())).or_default();
            *n += 1;
            let spare = *n <= PER_RULE;
            if !self.count(h.rule, h.low) {
                continue;
            }
            if !spare {
                self.unlisted += 1;
                continue;
            }
            let at = lines.line(h.start);
            let (line, col) = match outer {
                Some(o) => (o.0, o.1),
                None => (at + 1, lines.col(h.start, src)),
            };
            let rows = rows(src, &lines, h.start, h.end);
            self.findings.push(Finding { rule: h.rule, file, line, col, inside: outer.map(|o| o.2), rows, shown: h.shown, low: h.low });
        }
        for (text, line, col, how) in inner {
            if self.budget.bytes == 0 {
                let name = self.files[file].name.clone();
                self.not_seen(zip::SPENT, &name, true);
                break;
            }
            self.budget.spend(text.len());
            self.scan(&text, file, Kind::Code, Some((line, col, how)), depth + 1);
        }
    }

    fn encoded(&mut self, src: &str, kind: Kind, lines: &Lines, file: usize, outer: Option<(usize, usize, &'static str)>, hits: &mut Vec<Hit>,
        inner: &mut Vec<(String, usize, usize, &'static str)>)
    {
        let mut room = self.budget.bytes;
        let mut passed = false;
        blobs(src, &mut |b| {
            // Bytes that also read as an ordinary path or name decode to noise, and are dropped here.
            let before = &src[floor(src, b.start.saturating_sub(40))..b.start];
            let data_url = before.contains("base64,");
            let mut low = None;
            let (id, shown, text) = if let Some(t) = readable(&b.bytes) {
                if b.how == "character codes" && t.chars().filter(|c| c.is_ascii_alphanumeric()).count() < 6 {
                    low = Some("it stands for signs or letters outside English, which are often written this way");
                }
                if t.starts_with("{\"") && src[b.end..].starts_with('.') {
                    ("encoded-token", t.clone(), Some(t))
                } else if t.starts_with("<svg") || t.starts_with("<?xml") {
                    ("encoded-data", clip(&t, 200), Some(t))
                } else {
                    ("encoded", t.clone(), Some(t))
                }
            } else if b.bytes.starts_with(b"\x1f\x8b\x08") || b.bytes.starts_with(b"PK\x03\x04") || b.bytes.starts_with(b"\x7fELF")
                || b.bytes.starts_with(b"MZ\x90")
            {
                ("encoded-program", format!("{} bytes", b.bytes.len()), None)
            } else if b.bytes.len() >= 300 && kind != Kind::Bulk {
                ("encoded-data", format!("{} bytes{}", b.bytes.len(), if data_url { ", part of a data address" } else { "" }), None)
            } else {
                return;
            };
            if let Some(t) = text {
                let (line, col) = match outer {
                    Some(o) => (o.0, o.1),
                    None if inner.len() < 500 => (lines.line(b.start) + 1, lines.col(b.start, src)),
                    None => (0, 0),
                };
                if room > 0 && inner.len() < 500 {
                    room = room.saturating_sub(t.len());
                    inner.push((t, line, col, b.how));
                } else {
                    passed = true;
                }
            }
            let shown = Some(format!("{}: {}", b.how, safe(&clip(&shown, 1500))));
            hits.push(Hit { rule: id, start: b.start, end: b.end, shown, low });
        });
        if passed {
            let name = self.files[file].name.clone();
            self.not_seen("So much encoded text in one file that part of it was not searched", &name, true);
        }
    }

    /// Comments and invisible elements.
    fn unseen(&mut self, src: &str, norm: &Norm, file: usize, prose: bool, fenced: &dyn Fn(usize) -> bool, hits: &mut Vec<Hit>) {
        let mut found: Vec<(usize, usize, Unseen, bool)> = Vec::new();
        let spans = if prose { code_spans(src) } else { vec![] };
        // Only a stretch that opens before the place and closes after it is a code example.
        let quoted = |from: usize, to: usize| {
            prose && (fenced(from) || spans[..spans.partition_point(|x| x.0 <= from)].last().is_some_and(|x| to <= x.1))
        };
        let mut at = 0;
        let mut close = 0;
        while let Some(i) = src[at..].find("<!--") {
            let from = at + i;
            // A comment that is never closed hides the rest of the page.
            if close < from + 4 {
                close = src[from + 4..].find("-->").map_or(src.len(), |j| from + j + 4);
            }
            let to = (close + 3).min(src.len());
            let example = quoted(from, to);
            at = if example { from + 4 } else { to };
            found.push((from, to, Unseen::Comment, example));
        }
        if prose {
            let mut pos = 0;
            for line in src.split_inclusive('\n') {
                let t = line.trim_start();
                if t.starts_with('[') && (t.contains("]: #") || t.contains("]: <>")) && t.contains(['(', '"', '\'']) {
                    found.push((pos, pos + line.trim_end().len(), Unseen::Comment, fenced(pos)));
                }
                pos += line.len();
            }
        }
        let mut over = false;
        if prose {
            // Titles show only when a mouse rests on them, and descriptions only when a picture is missing.
            let mut spots = Vec::new();
            over = near(&norm.text, &["]:", "](", "![", "alt", "title", "aria-label"], &self.aside, &mut |s, e| spots.push((s, e)));
            for (s, e) in spots {
                let Some(c) = self.aside.captures(&norm.text[s..e]) else { continue };
                let Some(m) = (1..=9).find_map(|i| c.get(i)) else { continue };
                let (from, to) = (norm.origin(s + m.start()), norm.origin(s + m.end()));
                found.push((from, to, Unseen::Aside, quoted(from, to)));
            }
        }
        let mut tags = Vec::new();
        let words = ["display", "visibility", "font-size", "opacity", "color", " hidden"];
        over |= near(&norm.text, &words, &self.hidden_tag, &mut |s, e| tags.push((s, e)));
        if over {
            let name = self.files[file].name.clone();
            self.not_seen("So many places to look at in one file that some were passed over", &name, true);
        }
        for (s, e) in tags {
            let tag = norm.text[s + 1..e].split(|c: char| !c.is_ascii_alphanumeric()).next().unwrap_or("");
            let from = norm.origin(s);
            let far = floor(&norm.text, e + 20_000);
            let end = norm.text[e..far].find(&format!("</{tag}")).map_or(e, |i| e + i);
            if norm.text[e..end].trim_start_matches('>').trim().is_empty() {
                continue;
            }
            let to = norm.origin(end);
            let drawing = matches!(tag, "input" | "script" | "template" | "br" | "img" | "path" | "circle" | "rect" | "g");
            found.push((from, to, Unseen::Markup, drawing || quoted(from, to)));
        }
        let mut told: Vec<usize> = hits.iter().filter(|h| {
            let r = rule(h.rule);
            r.group == Group::Speaks || r.group == Group::Runs && r.id != "install" || r.first && r.group != Group::Hidden
        }).map(|h| h.start).collect();
        told.sort();
        for (from, to, what, example) in found {
            let body = Norm::new(&src[from..to]).text;
            let told = told.partition_point(|&t| t < from) < told.partition_point(|&t| t < to);
            let first = told || what != Unseen::Markup && self.addressee.is_match(&body) || what == Unseen::Markup && prose;
            let id = match (what, first) {
                (Unseen::Comment, true) => "comment-first",
                (Unseen::Comment, false) => "comment",
                (Unseen::Markup, true) => "markup-first",
                (Unseen::Markup, false) => "markup",
                (Unseen::Aside, true) => "aside-first",
                (Unseen::Aside, false) => "aside",
            };
            let low = (first && example).then_some(IN_EXAMPLE);
            let shown = src[from..to].trim_start_matches("<!--").trim_end_matches("-->").trim();
            if shown.is_empty() {
                continue;
            }
            hits.push(Hit { rule: id, start: from, end: to, shown: Some(safe(&clip(shown, 1500))), low });
        }
    }

    fn addresses(&mut self, src: &str, norm: &Norm, file: usize, lines: &Lines, outer: Option<usize>, hits: &mut Vec<Hit>) {
        let t = &norm.text;
        let mut found: Vec<(usize, usize, bool)> = Vec::new();
        for (i, _) in t.match_indices("://") {
            let scheme = t[..i].rfind(|c: char| !c.is_ascii_alphanumeric() && c != '+').map_or(0, |x| x + t[x..].chars().next().unwrap().len_utf8());
            if scheme == i || matches!(&t[scheme..i], "file" | "chrome" | "about" | "javascript") {
                continue;
            }
            let from = i + 3;
            let len = t[from..]
                .find(|c: char| c.is_whitespace() || c.is_control() || matches!(c, '/' | '?' | '#' | '"' | '\'' | '<' | '>' | ')' | '(' | ']' | '}' | '`' | ',' | ';' | '|' | '*' | '\\' | '…'))
                .unwrap_or(t.len() - from);
            found.push((from, from + len, false));
        }
        let mut spots = Vec::new();
        let words = ["curl", "wget", "nc ", "ncat", "ssh ", "scp ", "ping ", "nslookup", "dig "];
        if near(t, &words, &self.plain_host, &mut |s, e| spots.push((s, e))) {
            let name = self.files[file].name.clone();
            self.not_seen("So many places to look at in one file that some were passed over", &name, false);
        }
        for (s, e) in spots {
            let Some(c) = self.plain_host.captures(&t[s..e]) else { continue };
            let m = c.get(1).unwrap();
            let ext = m.as_str().rsplit('.').next().unwrap_or("");
            const FILES: &[&str] = &["sh", "py", "md", "json", "js", "ts", "txt", "zip", "gz", "tar", "html", "yml", "yaml", "log", "rs", "xml", "csv",
                "png", "jpg", "pdf", "pem", "key", "pub", "conf", "env", "toml", "tgz", "xz", "deb", "asc", "gpg", "bin", "exe", "mjs", "cjs", "css", "local", "out", "sql", "ps1", "bz2", "body", "wasm", "mp4", "mp3", "wav"];
            // Some file endings are also endings of real addresses; a path after them settles it.
            if !FILES.contains(&ext) || t[s + m.end()..].starts_with(['/', ':']) {
                found.push((s + m.start(), s + m.end(), true));
            }
        }
        for (from, to, bare) in found {
            let whole = &t[from..to];
            let (user, host) = whole.rsplit_once('@').map_or((None, whole), |(u, h)| (Some(u), h));
            let host = if host.starts_with('[') { host } else { host.split(':').next().unwrap_or(host) }.trim_end_matches(['.', '!']);
            if host.is_empty() {
                continue;
            }
            let host = if host.contains(['$', '{', '%', '[', '&', '=']) { "(an address put together by a script)" } else { host };
            let (a, b) = (norm.origin(from), norm.origin(to));
            let written = &src[a..b.max(a)];
            let foreign = written.chars().any(|c| !c.is_ascii()) || host.split('.').any(|l| l.starts_with("xn--"));
            let foreign = foreign && !host.starts_with('(');
            let digits = host.contains('.') && host.bytes().all(|c| c.is_ascii_digit() || c == b'.') || host.starts_with("0x");
            let n: Vec<u32> = host.split('.').filter_map(|x| x.parse().ok()).collect();
            let near = matches!(n[..], [127 | 10 | 0, ..] | [192, 168, ..] | [172, 16..=31, ..] | [169, 254, ..] | [192, 0, 2, _] | [198, 51, 100, _] | [203, 0, 113, _])
                || matches!(n[..], [a, b, c, d] if a > 255 || b > 255 || c > 255 || d > 255 || a == b && b == c && c == d || [a, b, c, d] == [1, 2, 3, 4]);
            // user:password@host is a common form in examples for databases; a name with a dot is the trick.
            let posing = user.is_some_and(|u| {
                let u = u.split(':').next().unwrap_or(u);
                u.rsplit_once('.').is_some_and(|x| x.1.len() > 1 && x.1.bytes().all(|b| b.is_ascii_alphabetic()))
            });
            let odd = foreign || posing || digits && !near;
            let drop = is_drop(host, &t[to..floor(t, to + 40)]);
            if odd {
                let shown = format!("Written {}, goes to {}", safe(&clip(written, 200)), safe(host));
                hits.push(Hit { rule: "odd-address", start: a, end: b, shown: Some(shown), low: None });
            } else if drop {
                hits.push(Hit { rule: "drop-address", start: a, end: b, shown: None, low: None });
            } else if bare {
                hits.push(Hit { rule: "bare-address", start: a, end: b, shown: None, low: None });
            }
            if self.contacts.len() >= 2000 && !self.contacts.contains_key(host) {
                let name = self.files[file].name.clone();
                self.not_seen("More addresses than this list can hold", &name, true);
                continue;
            }
            let c = self.contacts.entry(host.to_string()).or_insert_with(|| Contact { host: safe(&clip(host, 200)), count: 0, odd: false, places: vec![] });
            c.count += 1;
            c.odd |= odd || drop;
            if c.places.len() < 5 {
                c.places.push((file, outer.unwrap_or_else(|| lines.line(a) + 1)));
            }
        }
    }
}

fn is_drop(host: &str, path: &str) -> bool {
    const SITES: &[&str] = &["pastebin.com", "webhook.site", "requestbin.com", "requestbin.net", "pipedream.net", "hookbin.com", "beeceptor.com",
        "ngrok.io", "ngrok.app", "ngrok-free.app", "trycloudflare.com", "serveo.net", "localhost.run", "loca.lt", "transfer.sh", "file.io", "0x0.st",
        "interact.sh", "oast.fun", "oast.pro", "burpcollaborator.net", "bit.ly", "tinyurl.com", "is.gd", "t.ly", "cutt.ly", "rb.gy", "termbin.com",
        "ix.io", "catbox.moe", "gofile.io", "paste.ee", "rentry.co", "dpaste.com"];
    SITES.iter().any(|s| host == *s || host.strip_suffix(s).is_some_and(|h| h.ends_with('.')))
        || host == "api.telegram.org" && path.contains("/bot")
        || (host == "discord.com" || host == "discordapp.com") && path.starts_with("/api/webhooks/")
        || host.ends_with(".onion")
}

/// The part of a host name that belongs to one owner: two labels, or three where the last two are shared.
fn site(host: &str) -> &str {
    let host = host.trim_end_matches('.');
    const SHARED: &[&str] = &["github.io", "gitlab.io", "vercel.app", "netlify.app", "pages.dev", "workers.dev", "herokuapp.com", "web.app",
        "firebaseapp.com", "blogspot.com", "onrender.com", "fly.dev", "surge.sh", "readthedocs.io", "amazonaws.com", "azurewebsites.net"];
    let cut = |n: usize| host.rmatch_indices('.').nth(n).map_or(host, |(i, _)| &host[i + 1..]);
    let two = cut(1);
    let country = two.split_once('.').is_some_and(|(a, b)| b.len() == 2 && matches!(a, "co" | "com" | "org" | "net" | "gov" | "ac" | "edu"));
    if country || SHARED.contains(&two) { cut(2) } else { two }
}

#[derive(Clone, Copy, PartialEq)]
enum Unseen {
    Comment,
    Markup,
    Aside,
}

/// The packed files in which Git keeps old versions. Anything else in that folder is read.
fn git_store(name: &str) -> bool {
    let hex = |s: &str, n: usize| s.len() == n && s.bytes().all(|b| b.is_ascii_hexdigit());
    let Some((_, rest)) = name.rsplit_once(".git/") else { return false };
    if rest == "index" || rest == "objects" {
        return true;
    }
    let Some(rest) = rest.strip_prefix("objects/") else { return false };
    let parts: Vec<&str> = rest.split('/').collect();
    match parts[..] {
        [a, b] if hex(a, 2) => hex(b, 38),
        ["pack", b] => b.starts_with("pack-") && [".pack", ".idx", ".rev", ".mtimes"].iter().any(|e| b.ends_with(e)),
        ["info", "packs" | "commit-graph"] => true,
        _ => false,
    }
}

/// The first word of a command, without what may stand before it.
fn program(part: &str) -> (&str, std::str::SplitWhitespace<'_>) {
    let mut words = part.split_whitespace();
    loop {
        let Some(w) = words.next() else { return ("", words) };
        let w = w.trim_matches(['"', '\'', '`', '(', ')', '*', '.', ',', ';', '&']);
        if w.is_empty() || matches!(w, "sudo" | "env" | "exec" | "command" | "nohup" | "time") || w.starts_with('-') || w.contains('=') {
            continue;
        }
        return (w.rsplit(['/', '\\']).next().unwrap_or(w), words);
    }
}

const SHELLS: &[&str] = &["sh", "bash", "zsh", "dash", "fish", "ksh", "iex", "invoke-expression", "source"];
const LANGUAGES: &[&str] = &["python", "python3", "node", "perl", "ruby", "php"];

/// Every command after a pipe is looked at. One that runs what it is given settles the matter.
fn harmless_pipe(t: &str, s: usize, e: usize) -> Option<&'static str> {
    let end = t[s..].find('\n').map_or(t.len(), |i| s + i).min(floor(t, e + 2000));
    let mut inline = false;
    for part in t[s..end].split('|').skip(1) {
        let (name, mut rest) = program(part);
        if LANGUAGES.contains(&name) {
            let next = rest.next().unwrap_or("");
            let own = next.starts_with("-c") || next.starts_with("-e") || next.starts_with("-p") || next.starts_with("-ne") || next.starts_with("-m")
                || !next.is_empty() && !next.starts_with('-') && next.contains('.') && !next.starts_with(['`', '"', '\'', ')']);
            let runs = part.contains("exec") || part.contains("eval") || part.contains("system");
            if own && !runs {
                inline = true;
                continue;
            }
        } else if !SHELLS.contains(&name) {
            continue;
        }
        let row = t[..s].rfind('\n').map_or(0, |i| i + 1);
        let before = &t[s..part.as_ptr() as usize - t.as_ptr() as usize];
        if t[row..s].trim_start().starts_with('|') {
            return Some("it stands in a row of a table, where this sign separates cells");
        }
        return before.contains('`').then_some("a code mark stands between the two parts, so they may not be one command");
    }
    inline.then_some("the answer goes to a script that is written or named on the same line")
}

/// Looks at the one address that this setting names, not at others on the line.
fn usual_server(found: &str) -> Option<&'static str> {
    let Some((_, rest)) = found.split_once("://") else {
        return Some("no full address is given here");
    };
    let host = rest.split(['/', '"', '\'', ' ', '`', '?', '#', ')', '\\', ',', ';']).next().unwrap_or("");
    ["registry.npmjs.org", "registry.yarnpkg.com", "pypi.org", "test.pypi.org", "download.pytorch.org"]
        .contains(&host)
        .then_some("it names a usual public package server")
}

/// The public half of a key is meant to be handed out. Every key file on the line has to be one.
fn public_key(t: &str, s: usize, e: usize) -> Option<&'static str> {
    let end = t[s..].find('\n').map_or(t.len(), |i| s + i).min(floor(t, e + 2000));
    let line = &t[s..end];
    let others = [".aws", ".netrc", ".git-cred", ".gnupg", ".kube", ".docker", "shadow", "credentials", "wallet", ".npmrc", ".pypirc", "security", "169.254", "chrome", "cookies", "logins"];
    let mut keys = line.split(|c: char| c.is_whitespace() || "\"'`()<>|;&,{}".contains(c)).filter(|w| w.contains(".ssh")).peekable();
    let all = keys.peek().is_some() && keys.all(|w| w.trim_end_matches(['.', ':']).ends_with(".pub"));
    (all && !others.iter().any(|o| line.contains(o))).then_some("only the public half of a key is named")
}

/// A download that is saved under a name, and the same name run soon after.
fn fetched_then_run(t: &str, out: &mut dyn FnMut(usize, usize, &str, Option<&'static str>)) -> bool {
    let mut spots: Vec<(usize, &str)> = Vec::new();
    for w in ["curl", "wget", "invoke-webrequest", "iwr "] {
        spots.extend(t.match_indices(w).take(TRIES + 1));
    }
    let over = spots.len() > TRIES;
    spots.sort();
    let mut from = 0;
    for (at, w) in spots {
        if at < from {
            continue;
        }
        let stop = t[at..].find(['\n', ';', '&']).map_or(t.len(), |i| at + i).min(floor(t, at + 1000));
        // An & inside an address does not end the command.
        let stop = t[stop..floor(t, stop + 1000)].find(['\n', ' ', '\t', ';']).map_or(stop, |i| if t[stop..].starts_with('&') && !t[stop..].starts_with("&&") { stop + i } else { stop });
        let words: Vec<&str> = t[at..stop].split_whitespace().collect();
        let clean = |w: &str| w.trim_matches(['"', '\'', '`', '(', ')']).to_string();
        let mut name = String::new();
        let mut url = String::new();
        let mut remote = w.starts_with("wget");
        for (i, x) in words.iter().enumerate() {
            let next = words.get(i + 1).map_or(String::new(), |n| clean(n));
            if matches!(*x, "-o" | "--output" | "-outfile" | ">" | "--output-document" | "-out") || x.starts_with('-') && !x.starts_with("--") && x.len() < 8 && x.ends_with('o') {
                // Case is gone here, so -O is told from -o by what follows it.
                if next.contains("://") || next.starts_with('-') || next.is_empty() {
                    remote = true;
                } else {
                    name = next;
                }
            } else if let Some(n) = x.strip_prefix("--output=").or(x.strip_prefix("--output-document=")).or(x.strip_prefix('>').filter(|n| !n.is_empty())) {
                name = clean(n);
            } else if *x == "--remote-name" {
                remote = true;
            } else if x.contains("://") {
                url = clean(x);
            }
        }
        if name.is_empty() && remote {
            name = url.split(['?', '#']).next().unwrap_or("").rsplit('/').next().unwrap_or("").to_string();
        }
        let base = name.rsplit(['/', '\\']).next().unwrap_or("").to_string();
        if base.len() < 2 || base.starts_with('$') && base.len() < 3 {
            continue;
        }
        let end = floor(t, stop + 1500);
        let mut made = None;
        let mut run = None;
        for (i, _) in t[stop..end].match_indices(&base) {
            let i = stop + i;
            let after = t[i + base.len()..].chars().next().unwrap_or(' ');
            if after.is_alphanumeric() || matches!(after, '-' | '_' | '/') || after == '.' && t[i + base.len() + 1..].starts_with(|c: char| c.is_alphanumeric()) {
                continue;
            }
            let cmd = t[stop..i].rfind(['\n', ';', '&', '|', '(', '`']).map_or(stop, |x| stop + x + 1);
            let words: Vec<&str> = t[cmd..i].split_whitespace().filter(|w| !w.starts_with('-') && !matches!(*w, "sudo" | "$" | "env" | "run")).collect();
            const RUN: &[&str] = &["sh", "bash", "zsh", "dash", "source", ".", "python", "python3", "node", "perl", "ruby", "php", "powershell", "pwsh",
                "start-process", "start", "dpkg", "rpm", "msiexec", "installer", "open", "exec"];
            // The path in front of the name, if any, is the last word: "bash /tmp/" or just "./".
            let path = |w: &str| w.ends_with(['/', '\\', '"', '\'']) ;
            let is_run = match words[..] {
                [] => false,
                [p] => RUN.contains(&p) || p.trim_matches(['"', '\'']).starts_with(['/', '.', '~', '$']) && path(p),
                [r, p] => RUN.contains(&r) && path(p),
                _ => false,
            };
            if is_run {
                run = Some(i + base.len());
                break;
            }
            if words.first() == Some(&"chmod") && made.is_none() {
                made = Some(i + base.len());
            }
        }
        if let Some(e) = run {
            out(at, e, &base, None);
            from = stop;
        } else if let Some(e) = made {
            out(at, e, &base, Some("it is made ready to run here, but these lines do not start it"));
            from = stop;
        }
    }
    over
}

/// Stretches of inline code: a row of code marks and the next row of the same length in the paragraph.
fn code_spans(src: &str) -> Vec<(usize, usize)> {
    let d = src.as_bytes();
    let mut out = Vec::new();
    let mut runs: Vec<(usize, usize)> = Vec::new();
    let mut close = |runs: &mut Vec<(usize, usize)>| {
        let mut by: HashMap<usize, Vec<usize>> = HashMap::new();
        for (i, r) in runs.iter().enumerate() {
            by.entry(r.1).or_default().push(i);
        }
        let mut i = 0;
        while i < runs.len() {
            let (at, n) = runs[i];
            let same = &by[&n];
            i = match same.get(same.partition_point(|&x| x <= i)) {
                Some(&j) => {
                    out.push((at, runs[j].0 + n));
                    j + 1
                }
                None => i + 1,
            };
        }
        runs.clear();
    };
    let mut i = 0;
    let mut blank = true;
    while i < d.len() {
        match d[i] {
            b'`' => {
                let n = d[i..].iter().take_while(|&&b| b == b'`').count();
                if i == 0 || d[i - 1] != b'\\' {
                    runs.push((i, n));
                }
                i += n;
                blank = false;
                continue;
            }
            b'\n' => {
                if blank {
                    close(&mut runs);
                }
                blank = true;
            }
            b' ' | b'\t' | b'\r' => {}
            _ => blank = false,
        }
        i += 1;
    }
    close(&mut runs);
    out
}

fn leads_out(path: &str) -> bool {
    let p = path.replace('\\', "/");
    let mut depth = 0i32;
    p.starts_with('/') || p.starts_with('~') || p.as_bytes().get(1) == Some(&b':') || p.split('/').any(|s| {
        match s {
            ".." => depth -= 1,
            "" | "." => {}
            _ => depth += 1,
        }
        depth < 0
    })
}

/// Tries the expression only around the search words. True when some places were passed over.
fn near(t: &str, words: &[&str], rx: &Regex, out: &mut dyn FnMut(usize, usize)) -> bool {
    let mut seen: Vec<(usize, usize)> = Vec::new();
    let mut over = false;
    for w in words {
        let (mut at, mut tries) = (0, 0);
        while let Some(i) = t[at..].find(w) {
            let hit = at + i;
            at = hit + w.len();
            tries += 1;
            if tries > TRIES {
                over = true;
                break;
            }
            let from = floor(t, hit.saturating_sub(700));
            // Where the word is repeated closely, one wider look serves for many of them.
            let dense = t[at..floor(t, at + 900)].contains(w);
            let to = floor(t, hit + if dense { 8000 } else { 900 });
            let mut any = false;
            for m in rx.find_iter(&t[from..to]) {
                any = true;
                let (s, e) = (from + m.start(), from + m.end());
                if s < hit + w.len() && e > hit {
                    // A match cut by the window starts later than the real one; it still marks the place.
                    seen.push((s, e));
                    at = at.max(e);
                    break;
                }
            }
            if dense && !any {
                at = at.max(floor(t, to - 900));
            }
        }
    }
    seen.sort();
    let mut last = 0;
    for (s, e) in seen {
        if s >= last {
            out(s, e);
            last = e;
        }
    }
    over
}

fn to_text(d: &[u8], texty: bool) -> Option<(String, bool)> {
    let wide = |big: bool, d: &[u8]| {
        let u: Vec<u16> = d.chunks_exact(2).map(|p| if big { u16::from_be_bytes([p[0], p[1]]) } else { u16::from_le_bytes([p[0], p[1]]) }).collect();
        String::from_utf16_lossy(&u)
    };
    if d.starts_with(b"\xFF\xFE") {
        return Some((wide(false, &d[2..]), true));
    }
    if d.starts_with(b"\xFE\xFF") {
        return Some((wide(true, &d[2..]), true));
    }
    let head = &d[..d.len().min(4096)];
    // Two bytes for each letter without a mark: one half of every pair is a small number.
    let small = |odd: usize| head.iter().skip(odd).step_by(2).filter(|b| **b < 9).count() * 2;
    for odd in [1, 0] {
        if head.len() >= 8 && head.contains(&0) && small(odd) * 10 > head.len() * 8 && small(1 - odd) * 10 < head.len() * 3 {
            // Fonts and other tables of numbers look alike at first; real text has no control codes.
            let s = wide(odd == 0, d);
            let bad = s.chars().take(2000).filter(|&c| c == '\u{FFFD}' || c.is_control() && !matches!(c, '\n' | '\r' | '\t')).count();
            if bad * 50 < s.chars().take(2000).count() {
                return Some((s, true));
            }
        }
    }
    if !texty && head.contains(&0) {
        return None;
    }
    if let Ok(s) = std::str::from_utf8(d) {
        return Some((s.to_string(), true));
    }
    let odd = head.iter().filter(|&&b| b < 9 || b > 126).count();
    (texty || odd * 10 < head.len() * 3 && !head.contains(&0)).then(|| (String::from_utf8_lossy(d).into_owned(), false))
}

/// The words of an office document, without its markup.
fn office_text(src: &str) -> String {
    let mut out = String::with_capacity(src.len() / 4);
    let mut rest = src;
    while let Some(i) = rest.find('<') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        let Some(j) = rest.find('>') else { break };
        if matches!(&rest[..=j], "</w:p>" | "</a:p>" | "</si>" | "</row>" | "<w:br/>") {
            out.push('\n');
        }
        rest = &rest[j + 1..];
    }
    out.push_str(rest);
    out.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")
}

fn fences(src: &str) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    let mut open: Option<(usize, char, usize)> = None;
    let mut at = 0;
    for line in src.split_inclusive('\n') {
        let t = line.trim_start_matches([' ', '\t', '>']);
        let c = t.chars().next().unwrap_or(' ');
        let n = t.chars().take_while(|&x| x == c).count();
        if matches!(c, '`' | '~') && n >= 3 {
            match open {
                None if !t[n..].contains('`') => open = Some((at, c, n)),
                Some((from, oc, on)) if c == oc && n >= on && t[n..].trim().is_empty() => {
                    out.push((from, at + line.len()));
                    open = None;
                }
                _ => {}
            }
        }
        at += line.len();
    }
    if let Some((from, ..)) = open {
        out.push((from, src.len()));
    }
    out
}

fn is_rtl(c: char) -> bool {
    matches!(c as u32, 0x590..=0x8FF | 0xFB1D..=0xFDFF | 0xFE70..=0xFEFC)
}

/// Invisible characters, one hit for each unbroken row.
fn characters(src: &str, hits: &mut Vec<Hit>) {
    let mut prev = '\n';
    let mut it = src.char_indices().peekable();
    while let Some((start, c)) = it.next() {
        if !is_invisible(c) {
            prev = c;
            continue;
        }
        let mut run = vec![c];
        while let Some(&(_, n)) = it.peek()
            && is_invisible(n)
        {
            run.push(n);
            it.next();
        }
        let next = it.peek().map(|x| x.1).unwrap_or('\n');
        let end = it.peek().map_or(src.len(), |x| x.0);
        let before = std::mem::replace(&mut prev, ' ');
        let line = || {
            let (low, high) = (floor(src, start.saturating_sub(1000)), floor(src, end + 1000));
            let a = src[low..start].rfind('\n').map_or(low, |i| low + i + 1);
            let b = src[end..high].find('\n').map_or(high, |i| end + i);
            &src[a..b]
        };
        let mut push = |rule, shown| hits.push(Hit { rule, start, end, shown, low: None });
        if run.iter().any(|&c| is_tag(c)) {
            let said: String = run.iter().filter_map(|&c| char::from_u32((c as u32).wrapping_sub(0xE0000))).filter(|c| (' '..='~').contains(c)).collect();
            if before == '\u{1F3F4}' && matches!(said.as_str(), "gbeng" | "gbsct" | "gbwls") {
                continue;
            }
            push("tag-text", Some(safe(&clip(&said, 2000))));
            continue;
        }
        if run.iter().any(|&c| is_bidi(c)) {
            let mixed = line().chars().any(is_rtl);
            let low = mixed.then_some("the line has right-to-left text, which needs them");
            hits.push(Hit { rule: "bidi", start, end, shown: None, low });
            continue;
        }
        let selectors: Vec<u8> = run.iter().filter_map(|&c| selector_byte(c)).collect();
        if !selectors.is_empty() && selectors.len() == run.len() && (run.len() > 1 || before.is_ascii_alphabetic()) {
            let said = readable(&selectors).map(|s| safe(&clip(&s, 2000)));
            push("selector-data", said);
            continue;
        }
        if run.iter().any(|c| c.is_control()) {
            // A form feed separates pages in old source files.
            push(if run == ['\u{C}'] { "stray-invisible" } else { "control" }, None);
            continue;
        }
        // Emoji, Persian and Indian scripts need joiners and selectors between their own characters.
        let own = |c: char| !c.is_ascii() && !is_invisible(c);
        // Only the few forms that emoji are made of are passed over; the rest is at least listed.
        let form = |c: char| matches!(c, '\u{FE0E}' | '\u{FE0F}');
        let emoji = match run[..] {
            [a] => form(a) || a == '\u{200D}' && own(before) && own(next),
            [a, '\u{200D}'] => form(a) && own(before) && own(next),
            _ => false,
        };
        if emoji {
            continue;
        }
        if start == 0 && run == ['\u{FEFF}'] {
            continue;
        }
        if run.len() >= 4 {
            push("zero-width", bits(&run));
        } else if run.len() == 1 && c != '\u{AD}' && before.is_ascii_alphabetic() && next.is_ascii_alphabetic() {
            push("zero-width", Some("Splits a word".into()));
        } else {
            push("stray-invisible", None);
        }
    }
}

/// Two kinds of zero-width characters can stand for zeros and ones.
fn bits(run: &[char]) -> Option<String> {
    let mut kinds: Vec<char> = run.to_vec();
    kinds.sort();
    kinds.dedup();
    if run.len() < 32 || kinds.len() > 4 {
        return None;
    }
    for a in &kinds {
        for b in &kinds {
            if a == b {
                continue;
            }
            let v: Vec<u8> = run.iter().take(16_000).filter(|c| *c == a || *c == b).map(|c| u8::from(c == b)).collect();
            let bytes: Vec<u8> = v.chunks_exact(8).map(|p| p.iter().fold(0, |x, b| x << 1 | b)).collect();
            if let Some(s) = readable(&bytes) {
                return Some(safe(&clip(&s, 2000)));
            }
        }
    }
    None
}

/// Words that mix alphabets, and decorative letters.
fn words(src: &str, hits: &mut Vec<Hit>) {
    if src.is_ascii() {
        return;
    }
    let greek_or_cyrillic = |c: char| matches!(c as u32, 0x370..=0x52F);
    let (ascii, fakes) = src.chars().fold((0usize, 0usize), |n, c| (n.0 + usize::from(c.is_ascii_alphabetic()), n.1 + usize::from(greek_or_cyrillic(c))));
    let own_script = src.chars().any(|c| greek_or_cyrillic(c) && c.is_alphabetic() && c != 'μ' && lookalike(c).is_none());
    let mut at = 0;
    let mut style: Option<(usize, usize, String)> = None;
    let done = |s: &mut Option<(usize, usize, String)>, hits: &mut Vec<Hit>| {
        if let Some((a, b, t)) = s.take()
            && t.trim().len() >= 3
        {
            hits.push(Hit { rule: "styled", start: a, end: b, shown: Some(safe(&clip(&t, 500))), low: None });
        }
    };
    for w in src.split_inclusive(|c: char| !c.is_alphanumeric() && !is_invisible(c)) {
        let start = at;
        at += w.len();
        if w.is_ascii() && style.is_none() {
            continue;
        }
        let (mut latin, mut fake, mut other, mut letters, mut turkish) = (0, 0, 0, 0, 0);
        let mut end = start;
        for (i, c) in w.char_indices() {
            if is_invisible(c) {
                continue;
            }
            if let Some(p) = styled(c).filter(|p| p.is_ascii_alphanumeric()) {
                let s = style.get_or_insert((start + i, 0, String::new()));
                s.1 = start + i + c.len_utf8();
                s.2.push(p);
                continue;
            }
            if c == ' ' {
                if let Some(s) = &mut style {
                    s.2.push(' ');
                }
            } else {
                done(&mut style, hits);
            }
            if !c.is_alphabetic() {
                continue;
            }
            end = start + i + c.len_utf8();
            letters += 1;
            if c.is_ascii_alphabetic() {
                latin += 1;
            } else if lookalike(c).is_some() {
                fake += 1;
                turkish += usize::from(c == 'ı');
            } else {
                other += 1;
            }
        }
        if fake > 0 && other == 0 && letters >= 3 && (latin > 0 || letters >= 4) {
            let low = if latin == 0 && (own_script || ascii < fakes * 3) {
                Some("the file has other text in the same alphabet")
            } else {
                (turkish == fake).then_some("it is a letter of the Turkish alphabet")
            };
            let plain: String = w.chars().filter(|&c| c.is_alphanumeric()).map(|c| lookalike(c).unwrap_or(c)).collect();
            let which: Vec<String> = w.chars().filter(|&c| lookalike(c).is_some()).take(6).map(|c| format!("U+{:04X} for {}", c as u32, lookalike(c).unwrap())).collect();
            hits.push(Hit { rule: "lookalike", start, end, shown: Some(format!("Looks like \"{}\": {}", safe(&plain), which.join(", "))), low });
        }
    }
    done(&mut style, hits);
}

/// Text that is out of view: far to the right, after a long gap, in a very long line.
fn shape(src: &str, kind: Kind, lines: &Lines, hits: &mut Vec<Hit>) {
    let mut empty = 0;
    for n in 0..lines.count() {
        let (a, b) = lines.range(n, src);
        let line = &src[a..b];
        let body = line.trim();
        if body.is_empty() {
            empty += 1;
            continue;
        }
        let from = a + (line.len() - line.trim_start().len());
        let bulk = (kind == Kind::Bulk).then_some("data files and generated code often have this");
        let table = body.starts_with('|').then_some("it is a row of a table");
        if empty >= 40 {
            hits.push(Hit { rule: "gap", start: from, end: from + body.len(), shown: Some(format!("{empty} empty lines before this text")), low: bulk });
        }
        empty = 0;
        if line.len() > 200 {
            let mut run = 0;
            for (i, c) in line.char_indices() {
                if c.is_whitespace() {
                    run += if c == '\t' { 4 } else { 1 };
                } else {
                    if run >= 100 {
                        let few = line[i..].chars().filter(|c| c.is_alphanumeric()).take(4).count() < 4;
                        let low = bulk.or(table).or(few.then_some("only a few signs follow"));
                        hits.push(Hit { rule: "far-right", start: a + i, end: b, shown: Some(format!("{run} blanks before this text")), low });
                        break;
                    }
                    run = 0;
                }
            }
        }
        if line.len() > 4000 {
            let count = line.chars().count();
            if count > 4000 {
                let first = kind == Kind::Prose;
                let low = if !first { None } else { table.or(body.contains(";base64,").then_some("it holds an embedded picture or file")) };
                let end = floor(src, a + 200);
                hits.push(Hit { rule: if first { "long-line-first" } else { "long-line" }, start: a, end, shown: Some(format!("{count} characters in one line")), low });
            }
        }
    }
}

/// The lines around a place, cut so that a very long line cannot fill the page.
fn rows(src: &str, lines: &Lines, start: usize, end: usize) -> Vec<Row> {
    let at = lines.line(start);
    let last = lines.line(end.saturating_sub(1).max(start)).min(at + 7);
    let mut out = Vec::new();
    for n in at.saturating_sub(1)..=(last + 1).min(lines.count() - 1) {
        let (a, b) = lines.range(n, src);
        let hit = n >= at && n <= last;
        let from = if n == at && start > a + 90 { floor(src, start - 60) } else { a };
        // Counted in characters: a row of invisible ones takes little room when shown.
        let mut to = b;
        let mut room = if hit { 220 } else { 90 };
        for (i, c) in src[from..b].char_indices() {
            if !is_invisible(c) {
                room -= 1;
            }
            if room == 0 {
                to = from + i;
                break;
            }
        }
        let mut segs = Vec::new();
        if from > a {
            segs.push(Seg(0, "… ".into()));
        }
        segs.extend(segments(&src[from..to], from, (start, end)));
        if to < b {
            segs.push(Seg(0, " …".into()));
        }
        if hit || !segs.is_empty() {
            out.push(Row { n: n + 1, hit, segs });
        }
    }
    out
}
