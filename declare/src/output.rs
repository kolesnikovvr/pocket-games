//! The report as JSON (for the page and for other programs) and as plain text.
use crate::rules::{Group, rule};
use crate::text::safe;
use crate::{Finding, LIMITS, Report};
use std::fmt::Write;

fn quote(s: &str, o: &mut String) {
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 0x20 || crate::text::is_invisible(c) => {
                let mut b = [0u16; 2];
                for u in c.encode_utf16(&mut b) {
                    let _ = write!(o, "\\u{u:04x}");
                }
            }
            c => o.push(c),
        }
    }
    o.push('"');
}

fn list<T>(o: &mut String, items: impl IntoIterator<Item = T>, mut each: impl FnMut(&mut String, T)) {
    o.push('[');
    for (i, x) in items.into_iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        each(o, x);
    }
    o.push(']');
}

/// `with_text` adds the plain report, which the page offers for copying.
pub fn json(r: &Report, with_text: bool) -> String {
    let mut o = String::from("{\"tool\":\"declare-check\",\"version\":\"");
    o.push_str(env!("CARGO_PKG_VERSION"));
    let _ = write!(o, "\",\"look_first\":{},\"common\":{},\"complete\":{},\"read_any\":{},\"files\":", r.first(), r.common(), !r.incomplete(), r.read_any());
    list(&mut o, &r.files, |o, f| {
        o.push_str("{\"name\":");
        quote(&f.name, o);
        let _ = write!(o, ",\"size\":{},\"lines\":{}", f.size, f.lines);
        if let Some(p) = f.problem {
            o.push_str(",\"problem\":");
            quote(p, o);
        }
        o.push('}');
    });
    o.push_str(",\"findings\":");
    list(&mut o, &r.findings, |o, f| finding(o, r, f));
    o.push_str(",\"rules\":{");
    for (i, c) in r.counts.iter().enumerate() {
        let (id, x) = (c.id, rule(c.id));
        if i > 0 {
            o.push(',');
        }
        quote(id, &mut o);
        let _ = write!(o, ":{{\"group\":\"{}\",\"look_first\":{},\"count\":{},\"count_common\":{},\"title\":", x.group.key(), x.first, c.first, c.common);
        quote(x.title, &mut o);
        o.push_str(",\"why\":");
        quote(x.why, &mut o);
        o.push_str(",\"usual\":");
        quote(x.usual, &mut o);
        o.push('}');
    }
    o.push_str("},\"groups\":");
    list(&mut o, Group::ALL, |o, g| {
        let _ = write!(o, "[\"{}\",\"{}\",\"{}\"]", g.key(), g.title(), g.advice());
    });
    o.push_str(",\"addresses\":");
    list(&mut o, &r.contacts, |o, c| {
        o.push_str("{\"host\":");
        quote(&c.host, o);
        let _ = write!(o, ",\"count\":{},\"unusual\":{},\"places\":", c.count, c.odd);
        list(o, &c.places, |o, p| {
            let _ = write!(o, "[{},{}]", p.0, p.1);
        });
        o.push('}');
    });
    o.push_str(",\"not_seen\":");
    list(&mut o, &r.blind, |o, b| {
        o.push_str("{\"what\":");
        quote(&b.what, o);
        let _ = write!(o, ",\"count\":{},\"matters\":{},\"files\":", b.count, b.serious);
        list(o, &b.files, |o, f| quote(f, o));
        o.push('}');
    });
    o.push_str(",\"limits\":");
    list(&mut o, LIMITS, |o, l| quote(l, o));
    if with_text {
        o.push_str(",\"text\":");
        quote(&text(r, false), &mut o);
    }
    o.push('}');
    o
}

fn finding(o: &mut String, r: &Report, f: &Finding) {
    let _ = write!(o, "{{\"rule\":\"{}\",\"file\":{},\"name\":", f.rule, f.file);
    quote(&r.files[f.file].name, o);
    let _ = write!(o, ",\"line\":{},\"column\":{}", f.line, f.col);
    if let Some(i) = f.inside {
        o.push_str(",\"decoded_from\":");
        quote(i, o);
    }
    if let Some(s) = &f.shown {
        o.push_str(",\"shown\":");
        quote(s, o);
    }
    let _ = write!(o, ",\"look_first\":{}", f.first());
    if let Some(l) = f.low {
        o.push_str(",\"listed_lower_because\":");
        quote(l, o);
    }
    o.push_str(",\"rows\":");
    list(o, &f.rows, |o, row| {
        let _ = write!(o, "{{\"n\":{},\"hit\":{},\"parts\":", row.n, row.hit);
        list(o, &row.segs, |o, s| {
            let _ = write!(o, "[{},", s.0);
            quote(&s.1, o);
            o.push(']');
        });
        o.push('}');
    });
    o.push('}');
}

fn line_of(f: &Finding) -> String {
    let mut s = String::new();
    for x in f.rows.iter().find(|r| r.hit).map(|r| &r.segs[..]).unwrap_or(&[]) {
        if x.0 == 2 {
            let _ = write!(s, "[{}]", x.1);
        } else {
            s.push_str(&x.1);
        }
    }
    crate::text::clip(s.trim(), 200)
}

pub fn text(r: &Report, all: bool) -> String {
    let mut o = String::new();
    let _ = writeln!(o, "Anything to Declare? What is easy to miss in these files (version {})\n", env!("CARGO_PKG_VERSION"));
    let many = |n: usize, one: &str, more: &str| format!("{n} {}", if n == 1 { one } else { more });
    if !r.read_any() {
        o.push_str("NOT CHECKED: none of these files could be read as text. See \"Not seen\" below.\n");
    } else if r.incomplete() {
        o.push_str("NOT EVERYTHING WAS READ. See \"Not seen\" below.\n");
    }
    let _ = writeln!(o, "{}. {} to look at first, {} of common kinds. {}.",
        many(r.files.len(), "file", "files"), many(r.first(), "place", "places"), r.common(), many(r.contacts.len(), "address", "addresses"));
    for part in [true, false] {
        if !part && r.common() > 0 {
            o.push_str("\nCOMMON IN SKILLS\n\n");
            for c in r.counts.iter().filter(|c| c.common > 0) {
                let _ = writeln!(o, "  {} ({})", rule(c.id).title, c.common);
            }
        }
        let mut last = "";
        let mut group = None;
        // A place that an exception moved down is always written out, with the reason.
        for f in r.findings.iter().filter(|f| f.first() == part && (part || all || f.low.is_some())) {
            let x = rule(f.rule);
            if last.is_empty() && part {
                o.push_str("\nLOOK AT FIRST\n");
            }
            if part && group != Some(x.group) {
                group = Some(x.group);
                let _ = writeln!(o, "\n{}\n  What now: {}", x.group.title().to_uppercase(), x.group.advice());
            }
            if last != f.rule {
                let n = r.counts.iter().find(|c| c.id == f.rule).map_or(0, |c| if part { c.first } else { c.common });
                let _ = writeln!(o, "\n{} ({n})\n  {}\n  In ordinary skills: {}", x.title, x.why, x.usual);
                last = f.rule;
            }
            let _ = write!(o, "  - {}", r.files[f.file].name);
            if f.line > 0 {
                let _ = write!(o, ":{}:{}", f.line, f.col);
            }
            if let Some(i) = f.inside {
                let _ = write!(o, " (inside decoded {i})");
            }
            o.push('\n');
            let l = line_of(f);
            if !l.is_empty() {
                let _ = writeln!(o, "      {l}");
            }
            if let Some(s) = &f.shown {
                let _ = writeln!(o, "      => {}", crate::text::clip(s, 400));
            }
            if let Some(l) = f.low {
                let _ = writeln!(o, "      Listed lower because {l}.");
            }
        }
    }
    if !r.contacts.is_empty() {
        o.push_str("\nADDRESSES IN THE FILES\n\n");
        for c in r.contacts.iter().take(if all { usize::MAX } else { 60 }) {
            let _ = writeln!(o, "  {} ({}){}", c.host, c.count, if c.odd { "  unusual" } else { "" });
        }
        if !all && r.contacts.len() > 60 {
            let _ = writeln!(o, "  and {} more", r.contacts.len() - 60);
        }
    }
    o.push_str("\nNOT SEEN\n\n");
    for b in &r.blind {
        let _ = writeln!(o, "  {} ({})", b.what, b.count);
        for f in &b.files {
            let _ = writeln!(o, "    {f}");
        }
        if b.files.len() < b.count && !b.files.is_empty() {
            let _ = writeln!(o, "    and {} more", b.count - b.files.len());
        }
    }
    for l in LIMITS {
        let _ = writeln!(o, "  {l}");
    }
    debug_assert_eq!(safe(&o.replace('\n', "")), o.replace('\n', ""));
    o
}
