//! SVG and PDF writers.
use crate::{draw::*, font::{Font, Seg}, sheet::{place, Doc}};
use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write;

fn n(x: f64) -> String {
    let s = format!("{x:.3}");
    let s = s.trim_end_matches('0').trim_end_matches('.');
    if s == "-0" || s.is_empty() { "0".into() } else { s.into() }
}
fn hex(c: Rgb) -> String { format!("#{c:06x}") }

fn d(p: &[P]) -> String {
    let mut s = String::new();
    for q in p {
        let _ = match *q {
            P::M(x, y) => write!(s, "M{} {}", n(x), n(y)),
            P::L(x, y) => write!(s, "L{} {}", n(x), n(y)),
            P::C(a, b, c, e, x, y) => write!(s, "C{} {} {} {} {} {}", n(a), n(b), n(c), n(e), n(x), n(y)),
            P::Z => write!(s, "Z"),
        };
    }
    s
}
fn body(page: &Page, fonts: &[Font], used: &mut BTreeSet<(usize, u16)>) -> String {
    let mut s = String::new();
    for op in page {
        let _ = match op {
            Op::Fill(p, c) => write!(s, "<path fill=\"{}\" d=\"{}\"/>", hex(*c), d(p)),
            Op::Line { path, color, width, dash } => {
                let da = if *dash > 0. { format!(" stroke-dasharray=\"{0} {0}\"", n(*dash)) } else { String::new() };
                write!(s, "<path fill=\"none\" stroke=\"{}\" stroke-width=\"{}\" stroke-linecap=\"round\" stroke-linejoin=\"round\"{da} d=\"{}\"/>", hex(*color), n(*width), d(path))
            }
            Op::Text { x, y, size, font, color, s: t } => {
                let f = &fonts[*font];
                let k = size / f.upm;
                let _ = write!(s, "<g fill=\"{}\" transform=\"matrix({k:.6} 0 0 -{k:.6} {} {})\">", hex(*color), n(*x), n(*y));
                let mut at = 0.;
                for c in t.chars() {
                    let g = f.gid(c);
                    if c != ' ' && c != '\u{a0}' { used.insert((*font, g)); let _ = write!(s, "<use href=\"#g{font}_{g}\" x=\"{}\"/>", n(at)); }
                    at += f.adv(g);
                }
                write!(s, "</g>")
            }
        };
    }
    s
}
fn wrap(w: f64, h: f64, inner: String, fonts: &[Font], used: BTreeSet<(usize, u16)>) -> String {
    let mut s = format!("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{0}mm\" height=\"{1}mm\" viewBox=\"0 0 {0} {1}\"><defs>", n(w), n(h));
    for (f, g) in used {
        let _ = write!(s, "<path id=\"g{f}_{g}\" d=\"");
        for q in fonts[f].outline(g) {
            let _ = match q {
                Seg::M(x, y) => write!(s, "M{} {}", x.round(), y.round()),
                Seg::L(x, y) => write!(s, "L{} {}", x.round(), y.round()),
                Seg::Q(a, b, x, y) => write!(s, "Q{} {} {} {}", a.round(), b.round(), x.round(), y.round()),
                Seg::Z => write!(s, "Z"),
            };
        }
        s.push_str("\"/>");
    }
    let _ = write!(s, "</defs><path fill=\"#ffffff\" d=\"M0 0H{}V{}H0Z\"/>{inner}</svg>", n(w), n(h));
    s
}
/// One upright page, 1 to 8.
pub fn page_svg(doc: &Doc, page: usize, fonts: &[Font]) -> String {
    let mut u = BTreeSet::new();
    let b = body(&doc.pages[page - 1], fonts, &mut u);
    wrap(doc.w, doc.h, b, fonts, u)
}
pub fn sheet_svg(doc: &Doc, fonts: &[Font]) -> String {
    let mut u = BTreeSet::new();
    let mut b = String::new();
    for p in 1..=8 {
        let m = place(p, doc.w, doc.h);
        let _ = write!(b, "<g transform=\"matrix({} 0 0 {} {} {})\">{}</g>", m[0], m[0], n(m[1]), n(m[2]), body(&doc.pages[p - 1], fonts, &mut u));
    }
    b += &body(&doc.marks, fonts, &mut u);
    wrap(doc.w * 4., doc.h * 2., b, fonts, u)
}

const MM: f64 = 72. / 25.4;
const NAMES: [&str; 3] = ["PKTAAA+PocketSans", "PKTBBB+PocketSansBold", "PKTCCC+PocketSerif"];

pub fn pdf(doc: &Doc, fonts: &[Font]) -> Vec<u8> {
    // Characters per font, then one embedded subset for each font in use.
    let mut chars: Vec<BTreeSet<char>> = vec![BTreeSet::new(); fonts.len()];
    for op in doc.pages.iter().flatten().chain(&doc.marks) {
        if let Op::Text { font, s, .. } = op { chars[*font].extend(s.chars()) }
    }
    let subs: Vec<_> = fonts.iter().enumerate().map(|(i, f)| (!chars[i].is_empty()).then(|| f.subset(&chars[i], NAMES[i]))).collect();
    let ids: Vec<BTreeMap<u16, u16>> = subs.iter().map(|s| s.iter().flat_map(|s| s.1.iter().enumerate().map(|(n, &o)| (o, n as u16))).collect()).collect();

    let mut c = String::new();
    let rgb = |c: Rgb| format!("{} {} {}", n((c >> 16) as f64 / 255.), n((c >> 8 & 255) as f64 / 255.), n((c & 255) as f64 / 255.));
    let ops = |c: &mut String, page: &Page| {
        for op in page {
            let path = |c: &mut String, p: &[P]| for q in p {
                let _ = match *q {
                    P::M(x, y) => writeln!(c, "{} {} m", n(x), n(y)),
                    P::L(x, y) => writeln!(c, "{} {} l", n(x), n(y)),
                    P::C(a, b, d, e, x, y) => writeln!(c, "{} {} {} {} {} {} c", n(a), n(b), n(d), n(e), n(x), n(y)),
                    P::Z => writeln!(c, "h"),
                };
            };
            match op {
                Op::Fill(p, k) => { let _ = writeln!(c, "{} rg", rgb(*k)); path(c, p); c.push_str("f\n") }
                Op::Line { path: p, color, width, dash } => {
                    let da = if *dash > 0. { format!("[{0} {0}]", n(*dash)) } else { "[]".into() };
                    let _ = writeln!(c, "{} RG {} w {da} 0 d", rgb(*color), n(*width));
                    path(c, p); c.push_str("S\n")
                }
                Op::Text { x, y, size, font, color, s } => {
                    let _ = write!(c, "BT /F{font} {} Tf {} rg 1 0 0 -1 {} {} Tm <", n(*size), rgb(*color), n(*x), n(*y));
                    for ch in s.chars() { let _ = write!(c, "{:04x}", ids[*font].get(&fonts[*font].gid(ch)).unwrap_or(&0)); }
                    c.push_str("> Tj ET\n");
                }
            }
        }
    };
    let (pw, ph) = (doc.w * 4. * MM, doc.h * 2. * MM);
    let _ = writeln!(c, "{MM:.6} 0 0 -{MM:.6} 0 {ph:.4} cm 1 J 1 j");
    for p in 1..=8 {
        let m = place(p, doc.w, doc.h);
        let _ = writeln!(c, "q {} 0 0 {} {} {} cm", m[0], m[0], n(m[1]), n(m[2]));
        ops(&mut c, &doc.pages[p - 1]);
        c.push_str("Q\n");
    }
    ops(&mut c, &doc.marks);

    let mut objs: Vec<Vec<u8>> = vec![];
    let stream = |dict: String, b: &[u8]| { let mut v = format!("<<{dict}/Length {}>>\nstream\n", b.len()).into_bytes(); v.extend(b); v.extend(b"\nendstream"); v };
    let mut res = String::new();
    let mut fobj = vec![];
    for (i, s) in subs.iter().enumerate() {
        let Some((file, order)) = s else { continue };
        let f = &fonts[i];
        let o = 5 + fobj.len(); // objects 1 to 4 are fixed
        let _ = write!(res, "/F{i} {o} 0 R");
        let k = |x: f64| (x * 1000. / f.upm).round();
        let nm = NAMES[i];
        fobj.push(format!("<</Type/Font/Subtype/Type0/BaseFont/{nm}/Encoding/Identity-H/DescendantFonts[{} 0 R]/ToUnicode {} 0 R>>", o + 1, o + 2).into_bytes());
        let w: Vec<String> = order.iter().map(|&g| k(f.adv(g)).to_string()).collect();
        fobj.push(format!("<</Type/Font/Subtype/CIDFontType2/BaseFont/{nm}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor {} 0 R/CIDToGIDMap/Identity/DW 1000/W[0[{}]]>>", o + 3, w.join(" ")).into_bytes());
        let mut seen = BTreeMap::new();
        for &ch in &chars[i] { if let Some(&g) = ids[i].get(&f.gid(ch)) { if g != 0 { seen.entry(g).or_insert(ch); } } }
        let mut cm = String::from("/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n");
        for ch in seen.into_iter().collect::<Vec<_>>().chunks(100) {
            let _ = writeln!(cm, "{} beginbfchar", ch.len());
            for (g, u) in ch { let _ = writeln!(cm, "<{g:04x}> <{:04x}>", *u as u32); }
            cm.push_str("endbfchar\n");
        }
        cm.push_str("endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend");
        fobj.push(stream(String::new(), cm.as_bytes()));
        fobj.push(format!("<</Type/FontDescriptor/FontName/{nm}/Flags 4/FontBBox[{} {} {} {}]/ItalicAngle 0/Ascent {}/Descent {}/CapHeight 650/StemV 80/FontFile2 {} 0 R>>",
            k(f.bbox[0] as f64), k(f.bbox[1] as f64), k(f.bbox[2] as f64), k(f.bbox[3] as f64), k(f.ascent as f64), k(f.descent as f64), o + 4).into_bytes());
        fobj.push(stream(format!("/Length1 {}", file.len()), file));
    }
    let info = 5 + fobj.len();
    objs.push(b"<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>".to_vec());
    objs.push(b"<</Type/Pages/Kids[3 0 R]/Count 1>>".to_vec());
    objs.push(format!("<</Type/Page/Parent 2 0 R/MediaBox[0 0 {pw:.3} {ph:.3}]/Contents 4 0 R/Resources<</Font<<{res}>>>>>>").into_bytes());
    objs.push(stream(String::new(), c.as_bytes()));
    objs.extend(fobj);
    objs.push(b"<</Title(Pocket calendar 2027)/Producer(Pocket 2027)>>".to_vec());
    let mut v = b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n".to_vec();
    let mut at = vec![];
    for (i, o) in objs.iter().enumerate() {
        at.push(v.len());
        v.extend(format!("{} 0 obj\n", i + 1).bytes()); v.extend(o); v.extend(b"\nendobj\n");
    }
    let x = v.len();
    v.extend(format!("xref\n0 {}\n0000000000 65535 f \n", at.len() + 1).bytes());
    for a in &at { v.extend(format!("{a:010} 00000 n \n").bytes()) }
    v.extend(format!("trailer\n<</Size {}/Root 1 0 R/Info {info} 0 R>>\nstartxref\n{x}\n%%EOF\n", at.len() + 1).bytes());
    v
}
