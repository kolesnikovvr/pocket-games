//! Dates of the printed year, and the words on the page.
pub const YEAR: i32 = 2027;

pub fn leap(y: i32) -> bool { y % 4 == 0 && (y % 100 != 0 || y % 400 == 0) }
pub fn days(y: i32, m: u32) -> u32 { match m { 2 => 28 + leap(y) as u32, 4 | 6 | 9 | 11 => 30, _ => 31 } }
/// 0 = Monday ... 6 = Sunday (Sakamoto's rule, shifted).
pub fn weekday(y: i32, m: u32, d: u32) -> u32 {
    let t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4][m as usize - 1];
    let y = if m < 3 { y - 1 } else { y };
    ((y + y / 4 - y / 100 + y / 400 + t + d as i32 + 6) % 7) as u32
}

pub struct Lang { pub code: &'static str, pub months: [&'static str; 12], pub week: [&'static str; 7], pub short: [&'static str; 12], pub notes: &'static str, pub more: &'static str }
impl Lang {
    /// A date that cannot be misread: "5 Jan", "5. Jan", "5 янв".
    pub fn date(&self, m: u32, d: u32) -> String { format!("{d}{}\u{a0}{}", if self.code == "de" { "." } else { "" }, self.short[m as usize - 1].replace(' ', "\u{a0}")) }
}
pub const LANGS: [Lang; 8] = [
    Lang { code: "en", months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
        week: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], notes: "Notes", more: "More dates" },
    Lang { code: "ru", months: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
        week: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], short: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"], notes: "Заметки", more: "Ещё даты" },
    Lang { code: "vi", months: ["Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6", "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"],
        week: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"], short: ["thg 1", "thg 2", "thg 3", "thg 4", "thg 5", "thg 6", "thg 7", "thg 8", "thg 9", "thg 10", "thg 11", "thg 12"], notes: "Ghi chú", more: "Các ngày khác" },
    Lang { code: "uk", months: ["Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень", "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень"],
        week: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"], short: ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"], notes: "Нотатки", more: "Ще дати" },
    Lang { code: "es", months: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
        week: ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"], short: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], notes: "Notas", more: "Más fechas" },
    Lang { code: "de", months: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
        week: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], short: ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"], notes: "Notizen", more: "Weitere Termine" },
    Lang { code: "fr", months: ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"],
        week: ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"], short: ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"], notes: "Notes", more: "Autres dates" },
    Lang { code: "pt", months: ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"],
        week: ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"], short: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"], notes: "Notas", more: "Mais datas" },
];
