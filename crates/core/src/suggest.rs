/// " Did you mean `x`?" plus the valid options, for unknown-name errors.
pub fn hint<'a>(name: &str, options: impl IntoIterator<Item = &'a str>) -> String {
    let options: Vec<&str> = options.into_iter().collect();
    let best = options
        .iter()
        .map(|o| (distance(name, o), *o))
        .min()
        .filter(|(d, o)| *d <= (o.len().max(name.len()) / 3).max(1));
    let guess = best.map_or(String::new(), |(_, o)| format!(" Did you mean `{o}`?"));
    format!("{guess} Valid names: {}.", options.join(", "))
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
