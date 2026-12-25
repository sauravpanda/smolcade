use std::collections::BTreeMap;

/// Longest list of valid names in an error, counting a numbered series as one.
const LISTED: usize = 30;

/// " Did you mean `x`?" plus the valid options, for unknown-name errors.
pub fn hint<'a>(name: &str, options: impl IntoIterator<Item = &'a str>) -> String {
    let options: Vec<&str> = options.into_iter().collect();
    let (stem, number) = split_number(name);
    let best = options
        .iter()
        // For a missing `shot7`, `shot8` is no better a guess than any other shot.
        .filter(|o| number.is_empty() || split_number(o).0 != stem)
        .map(|o| (distance(name, o), *o))
        .min()
        .filter(|(d, o)| *d <= (o.len().max(name.len()) / 3).max(1));
    let guess = best.map_or(String::new(), |(_, o)| format!(" Did you mean `{o}`?"));
    format!("{guess} Valid names: {}.", list_names(options))
}

/// Joins names with commas. Four or more that differ only in the number at the
/// end become one entry, such as "cell1 to cell128 (128 names)".
pub fn list_names<'a>(names: impl IntoIterator<Item = &'a str>) -> String {
    let names: Vec<&str> = names.into_iter().collect();
    let mut series: BTreeMap<&str, Vec<(u64, &str)>> = BTreeMap::new();
    for name in &names {
        let (stem, number) = split_number(name);
        if let Ok(number) = number.parse() {
            series.entry(stem).or_default().push((number, name));
        }
    }
    let mut entries = vec![];
    for name in &names {
        let (stem, number) = split_number(name);
        let members = series.get(stem).filter(|_| number.parse::<u64>().is_ok());
        match members {
            Some(members) if members.len() >= 4 => {
                // The whole series goes where its first name was.
                if members[0].1 == *name {
                    let first = members.iter().min().expect("not empty").1;
                    let last = members.iter().max().expect("not empty").1;
                    entries.push(format!("{first} to {last} ({} names)", members.len()));
                }
            }
            _ => entries.push(name.to_string()),
        }
    }
    let more = entries.len().saturating_sub(LISTED);
    entries.truncate(LISTED);
    if more > 0 {
        entries.push(format!("and {more} more"));
    }
    entries.join(", ")
}

/// Splits "cell12" into "cell" and "12".
fn split_number(name: &str) -> (&str, &str) {
    name.split_at(name.trim_end_matches(|c: char| c.is_ascii_digit()).len())
}

fn distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut diagonal = row[0];
        row[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let substitute = diagonal + usize::from(ca != *cb);
            diagonal = row[j + 1];
            row[j + 1] = substitute.min(row[j] + 1).min(diagonal + 1);
        }
    }
    row[b.len()]
}
