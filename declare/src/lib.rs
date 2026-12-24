//! Shows what is easy to miss in an AI skill, plugin, rules file or prompt.
//!
//! Nothing from a checked file is run, opened or requested. The result is a list of places with an
//! explanation, and a list of what could not be seen. There is no verdict.
#![forbid(unsafe_op_in_unsafe_fn)]

pub mod decode;
pub mod output;
pub mod rules;
pub mod sample;
pub mod scan;
pub mod text;
#[cfg(target_arch = "wasm32")]
mod web;
pub mod zip;

/// A piece of shown text: 0 plain, 1 the found place, 2 a stand-in for something invisible.
#[derive(Clone, Debug, PartialEq)]
pub struct Seg(pub u8, pub String);

#[derive(Clone, Debug)]
pub struct Row {
    pub n: usize,
    pub hit: bool,
    pub segs: Vec<Seg>,
}

#[derive(Clone, Debug)]
pub struct Finding {
    pub rule: &'static str,
    pub file: usize,
    /// From 1. Zero when the finding is about the file and not about a place in it.
    pub line: usize,
    pub col: usize,
    /// Set when the place is in text that had to be decoded first.
    pub inside: Option<&'static str>,
    pub rows: Vec<Row>,
    /// What the hidden or encoded part says.
    pub shown: Option<String>,
    /// Why this place of a rare kind is listed among the common ones.
    pub low: Option<&'static str>,
}

impl Finding {
    pub fn first(&self) -> bool {
        rules::rule(self.rule).first && self.low.is_none()
    }
}

/// How many places a rule has among those to look at first, and among the common ones.
pub struct Count {
    pub id: &'static str,
    pub first: usize,
    pub common: usize,
}

pub struct File {
    pub name: String,
    pub size: u64,
    pub lines: usize,
    /// Why it was not read, or not to the end.
    pub problem: Option<&'static str>,
}

pub struct Contact {
    pub host: String,
    pub count: usize,
    pub odd: bool,
    /// File and line of the first places.
    pub places: Vec<(usize, usize)>,
}

/// Something that this check did not see.
pub struct Blind {
    pub what: String,
    pub files: Vec<String>,
    pub count: usize,
    /// True when readable content may have been missed, not just a picture.
    pub serious: bool,
}

pub struct Report {
    pub files: Vec<File>,
    pub findings: Vec<Finding>,
    /// Number of places for every rule, including those left out of `findings`.
    pub counts: Vec<Count>,
    pub contacts: Vec<Contact>,
    pub blind: Vec<Blind>,
}

impl Report {
    pub fn first(&self) -> usize {
        self.counts.iter().map(|c| c.first).sum()
    }
    pub fn common(&self) -> usize {
        self.counts.iter().map(|c| c.common).sum()
    }
    pub fn incomplete(&self) -> bool {
        self.blind.iter().any(|b| b.serious)
    }
    /// False when not one file could be read as text.
    pub fn read_any(&self) -> bool {
        self.files.iter().any(|f| f.lines > 0)
    }
}

pub struct Input {
    pub name: String,
    pub data: Vec<u8>,
    /// Given by the page or the command line when it did not load the file.
    pub skipped: Option<&'static str>,
    /// More than one when this stands for many skipped files that are only counted.
    pub times: usize,
}

impl Input {
    pub fn new(name: &str, data: impl Into<Vec<u8>>) -> Input {
        Input { name: name.into(), data: data.into(), skipped: None, times: 1 }
    }
}

/// Shared by everything in one check, so that nested or overlapping archives cannot add up.
pub struct Budget {
    pub bytes: usize,
    pub per_file: usize,
    pub files: usize,
}

impl Default for Budget {
    fn default() -> Self {
        Budget { bytes: 96 << 20, per_file: 12 << 20, files: 10_000 }
    }
}

impl Budget {
    pub fn room(&self) -> usize {
        self.bytes.min(self.per_file)
    }
    pub fn spend(&mut self, n: usize) {
        self.bytes = self.bytes.saturating_sub(n);
    }
    pub fn file(&mut self) -> bool {
        self.files = self.files.saturating_sub(1);
        self.files > 0
    }
}

pub fn check(files: Vec<Input>, budget: Budget) -> Report {
    scan::Scan::new(budget).run(files)
}

/// Shown with every result.
pub const LIMITS: &[&str] = &[
    "This page shows what an editor hides. It does not judge what sentences ask for.",
    "This is a list of what was found, not a judgement. An empty list does not mean that the files are safe.",
    "Sentences to the assistant are recognised in English and only in common wordings. A polite request in plain words can do as much harm and is not marked.",
    "Scripts are searched for known patterns. They are not run, so what they do with their input is not known.",
    "Pages, packages and scripts that are fetched from an address are not fetched here. They can change after you install.",
    "Text inside pictures, PDF files, sound and video is not read. Neither are ciphers, reversed text and home-made codes.",
];
