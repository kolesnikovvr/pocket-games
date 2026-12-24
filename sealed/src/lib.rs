//! A letter that opens at a chosen drand round.
//!
//! The letter is an ordinary age v1 file (C2SP age.md) with one `tlock` recipient, the format that drand's own `tle` and
//! tlock-js write. The link keeps only the parts of that file that vary; `Letter::age_file` puts the constant text back.
#[cfg(target_arch = "wasm32")]
mod wasm;

use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE_NO_PAD};
use base64::Engine;
use chacha20poly1305::{aead::Aead, ChaCha20Poly1305, KeyInit};
use drand_verify::{G2PubkeyRfc, Pubkey};
use hkdf::Hkdf;
use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};
use zeroize::{Zeroize, Zeroizing};

/// drand quicknet, as published at https://api.drand.sh/<chain hash>/info and in drand's documentation.
pub const CHAIN: &str = "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971";
pub const PUBLIC_KEY: &str = "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a";
pub const GENESIS: u64 = 1_692_803_367;
pub const PERIOD: u64 = 3;

/// First round published at or after a moment. Round 1 is published at genesis.
pub fn round_at(unix: u64) -> u64 {
    unix.saturating_sub(GENESIS).div_ceil(PERIOD) + 1
}
pub fn time_of(round: u64) -> u64 {
    GENESIS + (round.max(1) - 1) * PERIOD
}

const LAST_ROUND: u64 = (4_102_444_800 - GENESIS) / PERIOD; // the year 2100
const VERSION: char = '1';
const END: char = 'E'; // links end in a letter, so chat programs keep every character
const WRAPPED: usize = 96 + 16 + 16;
const FRAME: usize = 1 + 2 + 2 + 8;
const PAD: usize = 48;
pub const FROM_MAX: usize = 160;

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Fault {
    Cut = 1,
    Version = 2,
    TooLong = 3,
    BadKey = 4,
    Damaged = 5,
    Random = 6,
}

/// What everyone who has the link can see.
#[derive(Debug, PartialEq, Clone)]
pub struct Envelope {
    pub round: u64,
    pub kind: u8,
    pub from: String,
}
impl Envelope {
    fn bytes(&self) -> Result<Vec<u8>, Fault> {
        if self.from.len() > FROM_MAX || self.round == 0 || self.round > LAST_ROUND {
            return Err(Fault::TooLong);
        }
        let mut b = self.round.to_be_bytes()[3..].to_vec();
        b.push(self.kind);
        b.push(self.from.len() as u8);
        b.extend(self.from.as_bytes());
        Ok(b)
    }
}

#[derive(Debug, PartialEq, Clone)]
pub struct Letter {
    pub envelope: Envelope,
    pub age: AgeParts,
}

/// The parts of an age file with a single tlock recipient that are not constant.
#[derive(Debug, PartialEq, Clone)]
pub struct AgeParts {
    pub wrapped: [u8; WRAPPED],
    pub mac: [u8; 32],
    pub nonce: [u8; 16],
    pub body: Vec<u8>,
}

fn hkdf(key: &[u8], salt: &[u8], info: &[u8]) -> Zeroizing<[u8; 32]> {
    let mut out = Zeroizing::new([0; 32]);
    Hkdf::<Sha256>::new(Some(salt), key).expand(info, &mut *out).expect("32 bytes");
    out
}
fn header(round: u64, wrapped: &[u8]) -> String {
    let b = STANDARD_NO_PAD.encode(wrapped);
    format!("age-encryption.org/v1\n-> tlock {round} {CHAIN}\n{}\n{}\n{}\n---", &b[..64], &b[64..128], &b[128..])
}
fn header_mac(file_key: &[u8], round: u64, wrapped: &[u8]) -> Hmac<Sha256> {
    let mut m = <Hmac<Sha256> as Mac>::new_from_slice(&*hkdf(file_key, &[], b"header")).expect("any length");
    m.update(header(round, wrapped).as_bytes());
    m
}
// Everything fits in one 64 KiB chunk: counter 0, final flag 1.
const ONLY_CHUNK: [u8; 12] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
const CHUNK: usize = 64 * 1024;

fn public_key() -> Vec<u8> {
    (0..PUBLIC_KEY.len()).step_by(2).map(|i| u8::from_str_radix(&PUBLIC_KEY[i..i + 2], 16).unwrap()).collect()
}

impl AgeParts {
    pub fn encrypt(round: u64, plain: &[u8]) -> Result<Self, Fault> {
        if plain.len() > CHUNK {
            return Err(Fault::TooLong);
        }
        let mut file_key = Zeroizing::new([0u8; 16]);
        let mut nonce = [0u8; 16];
        getrandom::fill(&mut *file_key).map_err(|_| Fault::Random)?;
        getrandom::fill(&mut nonce).map_err(|_| Fault::Random)?;
        let mut out = vec![];
        tlock::encrypt(&mut out, &file_key[..], &public_key(), round).map_err(|_| Fault::Random)?;
        let wrapped: [u8; WRAPPED] = out.try_into().map_err(|_| Fault::Random)?;
        let mac = header_mac(&*file_key, round, &wrapped).finalize().into_bytes().into();
        let body = ChaCha20Poly1305::new((&*hkdf(&*file_key, &nonce, b"payload")).into())
            .encrypt(&ONLY_CHUNK.into(), plain)
            .map_err(|_| Fault::TooLong)?;
        Ok(Self { wrapped, mac, nonce, body })
    }

    /// `signature` is the beacon of `round`; it is checked against the pinned network key before use.
    /// tlock 0.0.10 panics when a wrapped key does not match; in the browser that ends only this one WASM instance.
    pub fn decrypt(&self, round: u64, signature: &[u8]) -> Result<Zeroizing<Vec<u8>>, Fault> {
        if signature.len() != 48 || !beacon_is_genuine(round, signature) {
            return Err(Fault::BadKey);
        }
        let mut key = Zeroizing::new(vec![]);
        tlock::decrypt(&mut *key, &self.wrapped[..], signature).map_err(|_| Fault::Damaged)?;
        key.resize(16, 0); // tlock drops trailing zeros
        header_mac(&key, round, &self.wrapped).verify_slice(&self.mac).map_err(|_| Fault::Damaged)?;
        ChaCha20Poly1305::new((&*hkdf(&key, &self.nonce, b"payload")).into())
            .decrypt(&ONLY_CHUNK.into(), &self.body[..])
            .map(Zeroizing::new)
            .map_err(|_| Fault::Damaged)
    }

    pub fn file(&self, round: u64) -> Vec<u8> {
        let mut f = header(round, &self.wrapped).into_bytes();
        f.extend(format!(" {}\n", STANDARD_NO_PAD.encode(self.mac)).bytes());
        f.extend(self.nonce);
        f.extend(&self.body);
        f
    }
}

pub fn beacon_is_genuine(round: u64, signature: &[u8]) -> bool {
    let key = G2PubkeyRfc::from_variable(&public_key()).expect("pinned key");
    key.verify(round, b"", signature).unwrap_or(false)
}

fn frame(envelope: &[u8], day: u16, text: &str) -> Result<Zeroizing<Vec<u8>>, Fault> {
    let packed = Zeroizing::new(miniz_oxide::deflate::compress_to_vec(text.as_bytes(), 9));
    let small = packed.len() < text.len();
    let stored = if small { &packed[..] } else { text.as_bytes() };
    let len = u16::try_from(stored.len()).map_err(|_| Fault::TooLong)?;
    let mut p = Zeroizing::new(Vec::with_capacity(FRAME + stored.len() + PAD));
    p.push(small as u8);
    p.extend(len.to_be_bytes());
    p.extend(day.to_be_bytes());
    p.extend(&Sha256::digest(envelope)[..8]);
    p.extend(stored);
    // Rounded up, so the link shows only roughly how long the letter is.
    let full = p.len().next_multiple_of(PAD);
    p.resize(full, 0);
    Ok(p)
}

#[derive(Debug, PartialEq)]
pub struct Opened {
    pub text: String,
    /// Days since 1970 when it was sealed, by the writer's clock.
    pub day: u16,
    /// False if somebody changed the outside of the envelope after sealing.
    pub envelope_intact: bool,
}

fn checksum(b: &[u8]) -> [u8; 4] {
    Sha256::new().chain_update(b"sealed-link-1").chain_update(b).finalize()[..4].try_into().unwrap()
}

impl Letter {
    pub fn seal(envelope: Envelope, day: u16, text: &str) -> Result<Self, Fault> {
        let plain = frame(&envelope.bytes()?, day, text)?;
        Ok(Self { age: AgeParts::encrypt(envelope.round, &plain)?, envelope })
    }

    /// Length of the code that `seal` would give, without sealing.
    pub fn measure(envelope: &Envelope, text: &str) -> Result<usize, Fault> {
        let e = envelope.bytes()?;
        let n = e.len() + WRAPPED + 32 + 16 + frame(&e, 0, text)?.len() + 16 + 4;
        Ok((n * 4).div_ceil(3) + 2)
    }

    pub fn code(&self) -> Result<String, Fault> {
        let mut b = self.envelope.bytes()?;
        let a = &self.age;
        b.extend(a.wrapped);
        b.extend(a.mac);
        b.extend(a.nonce);
        b.extend(&a.body);
        b.extend(checksum(&b));
        Ok(format!("{VERSION}{}{END}", URL_SAFE_NO_PAD.encode(b)))
    }

    pub fn parse(code: &str) -> Result<Self, Fault> {
        // Chat programs sometimes glue a full stop, a bracket or a quote to the end of a link.
        let code = code.trim_end_matches(|c: char| !c.is_ascii_alphanumeric() && c != '-' && c != '_');
        match code.chars().next() {
            Some(VERSION) => {}
            Some('2'..='9') => return Err(Fault::Version),
            _ => return Err(Fault::Cut),
        }
        let inner = code[1..].strip_suffix(END).ok_or(Fault::Cut)?;
        if inner.len() > 2 * CHUNK {
            return Err(Fault::Cut);
        }
        let all = URL_SAFE_NO_PAD.decode(inner).map_err(|_| Fault::Cut)?;
        let (b, sum) = all.split_last_chunk::<4>().ok_or(Fault::Cut)?;
        if checksum(b) != *sum {
            return Err(Fault::Cut);
        }
        fn take<'a>(b: &mut &'a [u8], n: usize) -> Result<&'a [u8], Fault> {
            let (a, rest) = b.split_at_checked(n).ok_or(Fault::Damaged)?;
            *b = rest;
            Ok(a)
        }
        let b = &mut &b[..];
        let round = take(b, 5)?.iter().fold(0, |r, x| r << 8 | *x as u64);
        let kind = take(b, 1)?[0];
        let n = take(b, 1)?[0] as usize;
        let from = String::from_utf8(take(b, n)?.to_vec()).map_err(|_| Fault::Damaged)?;
        let envelope = Envelope { round, kind, from };
        envelope.bytes().map_err(|_| Fault::Damaged)?;
        let wrapped = take(b, WRAPPED)?.try_into().unwrap();
        let mac = take(b, 32)?.try_into().unwrap();
        let nonce = take(b, 16)?.try_into().unwrap();
        if b.len() < 16 + FRAME {
            return Err(Fault::Damaged);
        }
        Ok(Self { envelope, age: AgeParts { wrapped, mac, nonce, body: b.to_vec() } })
    }

    pub fn open(&self, signature: &[u8]) -> Result<Opened, Fault> {
        let p = self.age.decrypt(self.envelope.round, signature)?;
        let (head, rest) = p.split_at_checked(FRAME).ok_or(Fault::Damaged)?;
        let stored = rest.get(..u16::from_be_bytes([head[1], head[2]]) as usize).ok_or(Fault::Damaged)?;
        let bytes = match head[0] {
            0 => stored.to_vec(),
            1 => miniz_oxide::inflate::decompress_to_vec_with_limit(stored, 1 << 20).map_err(|_| Fault::Damaged)?,
            _ => return Err(Fault::Version),
        };
        Ok(Opened {
            text: String::from_utf8(bytes).map_err(|e| {
                e.into_bytes().zeroize();
                Fault::Damaged
            })?,
            day: u16::from_be_bytes([head[3], head[4]]),
            envelope_intact: Sha256::digest(self.envelope.bytes()?)[..8] == head[5..13],
        })
    }

    /// The same letter as an armoured age file, which `tle --decrypt` opens without this page.
    pub fn age_file(&self) -> String {
        let b = STANDARD.encode(self.age.file(self.envelope.round));
        let mut s = String::from("-----BEGIN AGE ENCRYPTED FILE-----\n");
        for line in b.as_bytes().chunks(64) {
            s.push_str(std::str::from_utf8(line).unwrap());
            s.push('\n');
        }
        s + "-----END AGE ENCRYPTED FILE-----\n"
    }
}
