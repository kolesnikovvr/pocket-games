//! A small TrueType reader and subsetter. It only ever reads the fonts shipped with the page.
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Seg { M(f64, f64), L(f64, f64), Q(f64, f64, f64, f64), Z }

pub struct Font {
    d: Vec<u8>,
    tables: BTreeMap<[u8; 4], (usize, usize)>,
    pub cmap: BTreeMap<u32, u16>,
    pub upm: f64,
    pub ascent: i16,
    pub descent: i16,
    pub bbox: [i16; 4],
    pub glyphs: u16,
    hm: usize,
    long: bool,
}

fn u16at(d: &[u8], o: usize) -> u16 { if o + 2 <= d.len() { u16::from_be_bytes([d[o], d[o + 1]]) } else { 0 } }
fn i16at(d: &[u8], o: usize) -> i16 { u16at(d, o) as i16 }
fn u32at(d: &[u8], o: usize) -> u32 { (u16at(d, o) as u32) << 16 | u16at(d, o + 2) as u32 }
fn p16(v: &mut Vec<u8>, x: u16) { v.extend(x.to_be_bytes()) }
fn p32(v: &mut Vec<u8>, x: u32) { v.extend(x.to_be_bytes()) }
fn set16(v: &mut [u8], o: usize, x: u16) { v[o..o + 2].copy_from_slice(&x.to_be_bytes()) }

impl Font {
    pub fn parse(d: Vec<u8>) -> Option<Font> {
        let n = u16at(&d, 4) as usize;
        let mut tables = BTreeMap::new();
        for i in 0..n {
            let o = 12 + i * 16;
            let tag: [u8; 4] = d.get(o..o + 4)?.try_into().ok()?;
            let (a, l) = (u32at(&d, o + 8) as usize, u32at(&d, o + 12) as usize);
            if a + l > d.len() { return None }
            tables.insert(tag, (a, l));
        }
        let t = |k: &[u8; 4]| tables.get(k).map(|x| x.0);
        let (head, hhea, maxp, cm) = (t(b"head")?, t(b"hhea")?, t(b"maxp")?, t(b"cmap")?);
        t(b"glyf")?; t(b"loca")?; t(b"hmtx")?;
        let mut cmap = BTreeMap::new();
        for i in 0..u16at(&d, cm + 2) as usize {
            let s = cm + u32at(&d, cm + 8 + i * 8) as usize;
            if u16at(&d, s) != 4 || u16at(&d, cm + 4 + i * 8) == 1 { continue }
            let sc = u16at(&d, s + 6) as usize / 2;
            for k in 0..sc {
                let end = u16at(&d, s + 14 + k * 2);
                let start = u16at(&d, s + 16 + sc * 2 + k * 2);
                let delta = u16at(&d, s + 16 + sc * 4 + k * 2);
                let ro = s + 16 + sc * 6 + k * 2;
                let r = u16at(&d, ro) as usize;
                for u in start..=end {
                    if u == 0xffff { break }
                    let g = if r == 0 { u.wrapping_add(delta) } else {
                        let g = u16at(&d, ro + r + (u - start) as usize * 2);
                        if g == 0 { 0 } else { g.wrapping_add(delta) }
                    };
                    if g != 0 { cmap.insert(u as u32, g); }
                }
            }
            break;
        }
        Some(Font {
            upm: u16at(&d, head + 18) as f64,
            bbox: [0, 2, 4, 6].map(|k| i16at(&d, head + 36 + k)),
            long: u16at(&d, head + 50) == 1,
            ascent: i16at(&d, hhea + 4), descent: i16at(&d, hhea + 6),
            hm: u16at(&d, hhea + 34) as usize,
            glyphs: u16at(&d, maxp + 4),
            tables, cmap, d,
        })
    }
    fn t(&self, k: &[u8; 4]) -> usize { self.tables[k].0 }
    pub fn gid(&self, c: char) -> u16 { *self.cmap.get(&(c as u32)).unwrap_or(&0) }
    fn metric(&self, g: u16) -> (u16, i16) {
        let h = self.t(b"hmtx");
        let g = g as usize;
        if g < self.hm { (u16at(&self.d, h + g * 4), i16at(&self.d, h + g * 4 + 2)) }
        else { (u16at(&self.d, h + (self.hm - 1) * 4), i16at(&self.d, h + self.hm * 4 + (g - self.hm) * 2)) }
    }
    pub fn adv(&self, g: u16) -> f64 { self.metric(g).0 as f64 }
    /// Width of a string at a size, in the unit of the size.
    pub fn width(&self, s: &str, size: f64) -> f64 { s.chars().map(|c| self.adv(self.gid(c))).sum::<f64>() * size / self.upm }
    fn glyph(&self, g: u16) -> &[u8] {
        let (l, b, g) = (self.t(b"loca"), self.t(b"glyf"), g as usize);
        if g >= self.glyphs as usize { return &[] }
        let (a, z) = if self.long { (u32at(&self.d, l + g * 4) as usize, u32at(&self.d, l + g * 4 + 4) as usize) }
            else { (u16at(&self.d, l + g * 2) as usize * 2, u16at(&self.d, l + g * 2 + 2) as usize * 2) };
        self.d.get(b + a..b + z).unwrap_or(&[])
    }
    /// (offset of the glyph id, id, flags, end) for every part of a composite glyph.
    fn parts(g: &[u8]) -> Vec<(usize, u16, u16, usize)> {
        let mut v = vec![];
        if g.len() < 10 || i16at(g, 0) >= 0 { return v }
        let mut o = 10;
        loop {
            let f = u16at(g, o);
            let mut e = o + 4 + if f & 1 != 0 { 4 } else { 2 };
            if f & 8 != 0 { e += 2 } else if f & 0x40 != 0 { e += 4 } else if f & 0x80 != 0 { e += 8 }
            v.push((o + 2, u16at(g, o + 2), f, e));
            o = e;
            if f & 0x20 == 0 || o >= g.len() { return v }
        }
    }
    pub fn outline(&self, g: u16) -> Vec<Seg> {
        let mut v = vec![];
        self.walk(g, [1., 0., 0., 1., 0., 0.], &mut v, 0);
        v
    }
    fn walk(&self, gid: u16, m: [f64; 6], out: &mut Vec<Seg>, depth: u8) {
        let g = self.glyph(gid);
        if g.len() < 10 || depth > 5 { return }
        let n = i16at(g, 0);
        if n < 0 {
            for (o, id, f, _) in Self::parts(g) {
                let (dx, dy, mut q) = if f & 1 != 0 { (i16at(g, o + 2) as f64, i16at(g, o + 4) as f64, o + 6) }
                    else { (g[o + 2] as i8 as f64, g[o + 3] as i8 as f64, o + 4) };
                let mut r = || { let x = i16at(g, q) as f64 / 16384.; q += 2; x };
                let (a, b, c, d) = if f & 8 != 0 { let s = r(); (s, 0., 0., s) }
                    else if f & 0x40 != 0 { let x = r(); (x, 0., 0., r()) }
                    else if f & 0x80 != 0 { let a = r(); let b = r(); let c = r(); (a, b, c, r()) } else { (1., 0., 0., 1.) };
                self.walk(id, [
                    m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d,
                    m[0] * dx + m[2] * dy + m[4], m[1] * dx + m[3] * dy + m[5]], out, depth + 1);
            }
            return;
        }
        let n = n as usize;
        if n == 0 { return }
        let np = u16at(g, 10 + (n - 1) * 2) as usize + 1;
        let mut o = 12 + n * 2 + u16at(g, 10 + n * 2) as usize;
        let mut fl = vec![];
        while fl.len() < np {
            let f = *g.get(o).unwrap_or(&0); o += 1;
            fl.push(f);
            if f & 8 != 0 { for _ in 0..*g.get(o).unwrap_or(&0) { fl.push(f) } o += 1 }
        }
        let mut co = |short: u8, same: u8| {
            let mut p = 0i32;
            (0..np).map(|i| {
                let f = fl[i];
                if f & short != 0 { let v = *g.get(o).unwrap_or(&0) as i32; o += 1; p += if f & same != 0 { v } else { -v } }
                else if f & same == 0 { p += i16at(g, o) as i32; o += 2 }
                p as f64
            }).collect::<Vec<_>>()
        };
        let (xs, ys) = (co(2, 16), co(4, 32));
        let pt = |i: usize| (m[0] * xs[i] + m[2] * ys[i] + m[4], m[1] * xs[i] + m[3] * ys[i] + m[5], fl[i] & 1 != 0);
        let mut a = 0;
        for k in 0..n {
            let z = u16at(g, 10 + k * 2) as usize;
            if z < a + 1 { a = z + 1; continue }
            let p: Vec<_> = (a..=z).map(pt).collect();
            a = z + 1;
            let l = p.len();
            let mid = |p: (f64, f64, bool), q: (f64, f64, bool)| ((p.0 + q.0) / 2., (p.1 + q.1) / 2.);
            let (s, first) = match p.iter().position(|q| q.2) {
                Some(i) => ((p[i].0, p[i].1), i + 1),
                None => (mid(p[l - 1], p[0]), 0),
            };
            out.push(Seg::M(s.0, s.1));
            let cnt = if p.iter().any(|q| q.2) { l - 1 } else { l };
            let mut c: Option<(f64, f64, bool)> = None;
            for j in 0..cnt {
                let q = p[(first + j) % l];
                match (c, q.2) {
                    (None, true) => out.push(Seg::L(q.0, q.1)),
                    (None, false) => c = Some(q),
                    (Some(b), true) => { out.push(Seg::Q(b.0, b.1, q.0, q.1)); c = None }
                    (Some(b), false) => { let h = mid(b, q); out.push(Seg::Q(b.0, b.1, h.0, h.1)); c = Some(q) }
                }
            }
            if let Some(b) = c { out.push(Seg::Q(b.0, b.1, s.0, s.1)) }
            out.push(Seg::Z);
        }
    }
    /// Builds a new font with only these characters. Returns the file and the old glyph for each new one.
    pub fn subset(&self, chars: &BTreeSet<char>, name: &str) -> (Vec<u8>, Vec<u16>) {
        let mut order = vec![0u16];
        let mut to = BTreeMap::from([(0u16, 0u16)]);
        let mut map = vec![];
        for &c in chars {
            let g = self.gid(c);
            if g == 0 { continue }
            let n = *to.entry(g).or_insert_with(|| { order.push(g); order.len() as u16 - 1 });
            map.push((c as u32, n));
        }
        let mut i = 0;
        while i < order.len() {
            for (_, id, _, _) in Self::parts(self.glyph(order[i])) {
                to.entry(id).or_insert_with(|| { order.push(id); order.len() as u16 - 1 });
            }
            i += 1;
        }
        let (mut glyf, mut loca, mut hmtx) = (vec![], vec![], vec![]);
        for &g in &order {
            p32(&mut loca, glyf.len() as u32);
            let s = self.glyph(g);
            if s.len() >= 10 {
                let n = i16at(s, 0);
                if n < 0 {
                    let ps = Self::parts(s);
                    let mut c = s[..ps.last().unwrap().3].to_vec();
                    for (o, id, f, _) in ps { set16(&mut c, o, to[&id]); set16(&mut c, o - 2, f & !0x100) }
                    glyf.extend(c);
                } else {
                    let o = 10 + n as usize * 2;
                    let il = u16at(s, o) as usize;
                    glyf.extend(&s[..o]);
                    p16(&mut glyf, 0);
                    glyf.extend(&s[o + 2 + il..]);
                }
                while glyf.len() % 4 != 0 { glyf.push(0) }
            }
            let (a, l) = self.metric(g);
            p16(&mut hmtx, a); p16(&mut hmtx, l as u16);
        }
        p32(&mut loca, glyf.len() as u32);
        let tab = |k: &[u8; 4]| { let (a, l) = self.tables[k]; self.d[a..a + l].to_vec() };
        let mut head = tab(b"head"); head[8..12].fill(0); set16(&mut head, 50, 1);
        let mut hhea = tab(b"hhea"); set16(&mut hhea, 34, order.len() as u16);
        let mut maxp = tab(b"maxp"); set16(&mut maxp, 4, order.len() as u16);
        if maxp.len() >= 32 { set16(&mut maxp, 14, 1); for k in 8..14 { set16(&mut maxp, k * 2, 0) } }
        let mut segs: Vec<(u32, u32, u16)> = vec![];
        for (c, g) in map {
            let dl = g.wrapping_sub(c as u16);
            match segs.last_mut() { Some(s) if s.1 + 1 == c && s.2 == dl => s.1 = c, _ => segs.push((c, c, dl)) }
        }
        segs.push((0xffff, 0xffff, 1));
        let sc = segs.len() as u16;
        let mut cm = vec![];
        for x in [0, 1, 3, 1, 0, 12, 4, 16 + sc * 8, 0, sc * 2] { p16(&mut cm, x) }
        let e = 15 - sc.leading_zeros() as u16;
        for x in [2 << e, e, sc * 2 - (2 << e)] { p16(&mut cm, x) }
        for s in &segs { p16(&mut cm, s.1 as u16) }
        p16(&mut cm, 0);
        for s in &segs { p16(&mut cm, s.0 as u16) }
        for s in &segs { p16(&mut cm, s.2) }
        for _ in &segs { p16(&mut cm, 0) }
        let mut nm = vec![];
        let recs = [(0u16, "Copyright (c) 2003-2012, Philipp H. Poll, with Reserved Font Name \"Linux Libertine\" and \"Biolinum\". Modified and renamed.".to_string()), (1, name.into()), (2, "Regular".into()), (3, format!("{name} subset")), (4, name.into()), (6, name.replace(' ', "")),
            (13, "SIL Open Font License 1.1, see LICENSES.txt next to this file".into())];
        for x in [0, recs.len() as u16, 6 + 12 * recs.len() as u16] { p16(&mut nm, x) }
        let mut st = vec![];
        for (id, s) in recs {
            let b: Vec<u8> = s.encode_utf16().flat_map(|u| u.to_be_bytes()).collect();
            for x in [3, 1, 0x409, id, b.len() as u16, st.len() as u16] { p16(&mut nm, x) }
            st.extend(b);
        }
        nm.extend(st);
        let mut post = vec![0u8; 32]; post[1] = 3;
        let mut tabs: Vec<(&[u8; 4], Vec<u8>)> = vec![(b"cmap", cm), (b"glyf", glyf), (b"head", head), (b"hhea", hhea),
            (b"hmtx", hmtx), (b"loca", loca), (b"maxp", maxp), (b"name", nm), (b"post", post)];
        if self.tables.contains_key(b"OS/2") { tabs.insert(0, (b"OS/2", tab(b"OS/2"))) }
        let n = tabs.len() as u16;
        let e = 15 - n.leading_zeros() as u16;
        let mut f = vec![];
        p32(&mut f, 0x10000);
        for x in [n, 16 << e, e, n * 16 - (16 << e)] { p16(&mut f, x) }
        let sum = |b: &[u8]| b.chunks(4).fold(0u32, |a, c| { let mut w = [0; 4]; w[..c.len()].copy_from_slice(c); a.wrapping_add(u32::from_be_bytes(w)) });
        let (mut at, mut body, mut hd) = (12 + 16 * n as usize, vec![], 0);
        for (k, mut b) in tabs {
            let l = b.len();
            while b.len() % 4 != 0 { b.push(0) }
            if k == b"head" { hd = at }
            f.extend(k); p32(&mut f, sum(&b)); p32(&mut f, at as u32); p32(&mut f, l as u32);
            at += b.len();
            body.extend(b);
        }
        f.extend(body);
        let adj = 0xB1B0AFBAu32.wrapping_sub(sum(&f));
        f[hd + 8..hd + 12].copy_from_slice(&adj.to_be_bytes());
        (f, order)
    }
}
