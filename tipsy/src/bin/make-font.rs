//! make-font <folder>: writes all the fonts, from sober to six rounds.

fn main() -> std::io::Result<()> {
    let dir = std::env::args().nth(1).unwrap_or_else(|| "fonts".into());
    std::fs::create_dir_all(&dir)?;
    for rounds in 0..steady_now::ROUNDS.len() {
        let bytes = steady_now::build(rounds);
        let file = format!("{dir}/{}.ttf", steady_now::family(rounds).replace(' ', ""));
        std::fs::write(&file, &bytes)?;
        println!("{file}  {} bytes", bytes.len());
    }
    Ok(())
}
