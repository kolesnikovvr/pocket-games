//! Prints letters sealed to rounds that are already public, for tests/interop.mjs.
use sealed::{Envelope, Letter};
fn main() {
    for (round, text) in [(1000, "Short."), (123, "До встречи! ".repeat(60).as_str()), (1000, "")] {
        let l = Letter::seal(Envelope { round, kind: 0, from: "me".into() }, 20812, text).unwrap();
        println!("{}", l.age_file());
    }
}
