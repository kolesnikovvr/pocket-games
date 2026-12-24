//! bot [rounds] [names] [frames between drops] [first seed]: measures pacing, skill and what the leaning boat adds.
use overboo::bot::{play, Who};
use overboo::game::State;

fn main() {
    let first: u64 = std::env::args().nth(4).and_then(|v| v.parse().ok()).unwrap_or(0);
    let rounds: u64 = std::env::args().nth(1).and_then(|v| v.parse().ok()).unwrap_or(100);
    let only = std::env::args().nth(2).unwrap_or_default();
    let pace: u32 = std::env::args().nth(3).and_then(|v| v.parse().ok()).unwrap_or(100);
    println!("boat    player    arrive%  coins p10/50/90     dropped  sec  chain  biggest(avg)  max  over/round worst-lean  swept/merges heaves");
    for leans in [false, true] {
        for (name, who) in [("random", Who::Random), ("middle", Who::Middle), ("sensible", Who::Sensible), ("blind", Who::Blind), ("ahead", Who::Ahead), ("rocker", Who::Rocker), ("heaver", Who::Heaver), ("seer", Who::Seer), ("shaker", Who::Shaker), ("jolter", Who::Jolter)] {
            let label = format!("{}-{name}", if leans { "leaning" } else { "fixed" });
            if !only.split(',').any(|o| label.contains(o)) {
                continue;
            }
            let n = if matches!(who, Who::Ahead | Who::Rocker) { rounds.div_ceil(5) } else { rounds };
            let all: Vec<_> = std::thread::scope(|t| {
                let jobs: Vec<_> = (0..2).map(|j| t.spawn(move || {
                    (j..n).step_by(2).map(|s| play(who, s + first, leans, pace)).collect::<Vec<_>>()
                })).collect();
                jobs.into_iter().flat_map(|j| j.join().unwrap()).collect()
            });
            let avg = |f: &dyn Fn(&overboo::game::Game) -> f32| all.iter().map(f).sum::<f32>() / n as f32;
            let mut coins: Vec<u32> = all.iter().map(|g| g.coins).collect();
            coins.sort();
            let at = |p: usize| coins[(coins.len() - 1) * p / 100];
            println!("{:7} {:9} {:5.0}  {:5}/{:5}/{:5}  {:7.0} {:5.0}  {:5.1}  {:5.1} {:5} {:6.2} {:6.2}  {:4.1}/{:4.1} {:4.0}",
                if leans { "leaning" } else { "fixed" }, name,
                avg(&|g| (g.state == State::Arrived) as u8 as f32 * 100.0), at(10), at(50), at(90),
                avg(&|g| g.dropped as f32), avg(&|g| g.frame as f32 / 60.0), avg(&|g| g.best_chain as f32),
                avg(&|g| g.biggest as f32), all.iter().map(|g| g.biggest).max().unwrap(), avg(&|g| g.lost as f32),
                avg(&|g| g.world.worst_lean), avg(&|g| g.swept as f32), avg(&|g| g.merges as f32), avg(&|g| g.heaves as f32));
        }
    }
}
