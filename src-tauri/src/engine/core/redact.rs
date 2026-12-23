// Secrets never leave the process: home folder, access tokens, session ids and addresses are cut
// from logs before they are shown live or included in a crash report.

/// Only text files under logs/ or crash-reports/ count as shareable logs.
pub(crate) fn is_log_path(name: &str) -> bool {
    let n = name.replace('\\', "/");
    let known_dir = n.starts_with("logs/") || n.starts_with("crash-reports/");
    let known_ext = n.ends_with(".log") || n.ends_with(".txt");
    known_dir && known_ext
}

/// Лог показывается в чате и попадает в отчёт о вылете: домашняя папка (в ней имя пользователя)
/// заменяется на «~», а значение --accessToken вырезается (аудит 24.09.2026, R8).
pub(crate) fn redact_log(content: &str, home: Option<&str>) -> String {
    let mut out = content.to_string();
    if let Some(h) = home
        .map(|h| h.trim_end_matches(['/', '\\']))
        .filter(|h| h.len() > 1)
    {
        let mut variants = vec![h.to_string(), h.replace('\\', "/"), h.replace('/', "\\")];
        variants.dedup();
        for v in variants {
            out = out.replace(&v, "~");
        }
    }
    let mut out = hide_flag_value(&out, "--accessToken");
    for key in SECRET_KEYS {
        if out.contains(key) {
            out = hide_after(&out, key);
        }
    }
    let out = mask_user_dirs(&out);
    mask_ip_addresses(&out)
}

/// Lines a legacy game prints with the session in them: 1.8.9 and 1.7.10 write
/// «(Session ID is token:<access>:<uuid>)». Cut in every log that leaves the process:
/// the public page and the live log on screen both go through `redact_log`.
const SECRET_KEYS: [&str; 3] = ["Session ID is ", "accessToken=", "access_token="];

/// The nick never replaces a fragment shorter than this: «Al» would eat half the log.
const NICK_MIN_CHARS: usize = 3;

/// A line of the live log before it reaches the screen. Players send screenshots of it to
/// support and streamers keep it open on air, so the account token, the session id and the
/// home folder are always cut; the nick only when the player asks (`nick`). The log file on
/// disk keeps everything: it is what a crash is read from.
pub(crate) fn redact_live_line(line: &str, home: Option<&str>, nick: Option<&str>) -> String {
    let mut out = redact_log(line, home);
    if let Some(n) = nick
        .map(str::trim)
        .filter(|n| n.chars().count() >= NICK_MIN_CHARS)
    {
        out = replace_ci(&out, n, "Player");
    }
    out
}

/// Case-insensitive replacement of every `needle` (a nick: «Steve», «steve», «STEVE»).
///
/// Matches char by char on the original text: lowercasing a whole line changes the
/// byte length of some chars (`Ⱥ` 2→3, the ohm sign U+2126 3→2), and offsets taken from
/// the lowered copy cut the original mid-char (panic, the live log froze).
pub(crate) fn replace_ci(text: &str, needle: &str, with: &str) -> String {
    let want: Vec<char> = needle.chars().flat_map(char::to_lowercase).collect();
    if want.is_empty() {
        return text.to_string();
    }
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    let mut i = 0;
    while i < chars.len() {
        match ci_match_len(&chars[i..], &want) {
            Some(n) => {
                out.push_str(&text[last..chars[i].0]);
                out.push_str(with);
                i += n;
                last = chars.get(i).map_or(text.len(), |c| c.0);
            }
            None => i += 1,
        }
    }
    out.push_str(&text[last..]);
    out
}

/// How many chars at the start of `from` lowercase exactly into `want`.
fn ci_match_len(from: &[(usize, char)], want: &[char]) -> Option<usize> {
    let mut k = 0;
    for (n, &(_, c)) in from.iter().enumerate() {
        for l in c.to_lowercase() {
            if want.get(k) != Some(&l) {
                return None;
            }
            k += 1;
        }
        if k == want.len() {
            return Some(n + 1);
        }
    }
    None
}

/// The value right after `key` (up to a space, quote or bracket) becomes «<hidden>».
pub(crate) fn hide_after(text: &str, key: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(i) = rest.find(key) {
        let after = i + key.len();
        out.push_str(&rest[..after]);
        let tail = &rest[after..];
        let end = tail
            .find([' ', ',', '&', '"', '\'', ']', ')', '\n', '\r', '\t'])
            .unwrap_or(tail.len());
        if end > 0 {
            out.push_str("<hidden>");
        }
        rest = &tail[end..];
    }
    out.push_str(rest);
    out
}

const USER_DIR_MARKERS: [&str; 4] = [
    "\\Users\\",
    "/Users/",
    "/home/",
    "\\Documents and Settings\\",
];

/// A log can mention another account's folder or a path the home check missed
/// (a second drive, a junction); the segment after the marker is the OS username.
fn mask_user_dirs(text: &str) -> String {
    let mut out = text.to_string();
    for marker in USER_DIR_MARKERS {
        let mut rebuilt = String::with_capacity(out.len());
        let mut rest = out.as_str();
        while let Some(i) = rest.find(marker) {
            let after = i + marker.len();
            rebuilt.push_str(&rest[..after]);
            let tail = &rest[after..];
            let end = tail
                .find([
                    '/', '\\', '\'', '"', ',', ')', ']', '\n', '\r', ' ', '\t', ':', ';',
                ])
                .unwrap_or(tail.len());
            let name = &tail[..end];
            let keep = name.is_empty()
                || name.eq_ignore_ascii_case("Public")
                || name.eq_ignore_ascii_case("Shared")
                || name == "<user>";
            rebuilt.push_str(if keep { name } else { "<user>" });
            rest = &tail[end..];
        }
        rebuilt.push_str(rest);
        out = rebuilt;
    }
    out
}

fn ip_neighbour_blocks(c: Option<char>) -> bool {
    c.is_some_and(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+'))
}

fn ipv4_at(chars: &[char], start: usize) -> Option<usize> {
    let mut i = start;
    for octet in 0..4 {
        let from = i;
        while i < chars.len() && chars[i].is_ascii_digit() && i - from < 3 {
            i += 1;
        }
        if i == from {
            return None;
        }
        if i < chars.len() && chars[i].is_ascii_digit() {
            return None;
        }
        let value: u32 = chars[from..i].iter().collect::<String>().parse().ok()?;
        if value > 255 {
            return None;
        }
        if octet < 3 {
            if chars.get(i) != Some(&'.') {
                return None;
            }
            i += 1;
        }
    }
    Some(i)
}

fn ipv6_at(chars: &[char], start: usize) -> Option<usize> {
    let mut i = start;
    while i < chars.len() && (chars[i].is_ascii_hexdigit() || chars[i] == ':') {
        i += 1;
    }
    let token: String = chars[start..i].iter().collect();
    let colons = token.matches(':').count();
    let groups = token.split(':').filter(|g| !g.is_empty()).count();
    let has_digit = token.chars().any(|c| c.is_ascii_digit());
    let looks_v6 = has_digit && ((token.contains("::") && groups >= 2) || colons == 7);
    let loopback = token == "::1" || token == "::";
    (looks_v6 && !loopback && !token.contains(":::")).then_some(i)
}

/// Server and player addresses appear in connection lines; they identify the
/// player and the server owner, so a public log keeps only loopback.
pub(crate) fn mask_ip_addresses(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        let before = if i == 0 { None } else { Some(chars[i - 1]) };
        let starts_token = !ip_neighbour_blocks(before) && before != Some(':');
        if starts_token && chars[i].is_ascii_digit() {
            if let Some(end) = ipv4_at(&chars, i) {
                if !ip_neighbour_blocks(chars.get(end).copied()) {
                    let ip: String = chars[i..end].iter().collect();
                    let local = ip.starts_with("127.") || ip == "0.0.0.0";
                    out.push_str(if local { &ip } else { "<ip>" });
                    i = end;
                    continue;
                }
            }
        }
        if starts_token && (chars[i].is_ascii_hexdigit() || chars[i] == ':') {
            if let Some(end) = ipv6_at(&chars, i) {
                if !chars
                    .get(end)
                    .is_some_and(|c| c.is_ascii_alphanumeric() || *c == '.')
                {
                    out.push_str("<ip>");
                    i = end;
                    continue;
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn hide_flag_value(text: &str, flag: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(pos) = rest.find(flag) {
        let after = pos + flag.len();
        out.push_str(&rest[..after]);
        let tail = &rest[after..];
        let gap = tail.len() - tail.trim_start_matches([' ', ',', '=', '\t']).len();
        out.push_str(&tail[..gap]);
        let value = &tail[gap..];
        let end = value
            .find([' ', ',', ']', '\n', '\r', '"', '\''])
            .unwrap_or(value.len());
        if end > 0 {
            out.push_str("<hidden>");
        }
        rest = &value[end..];
    }
    out.push_str(rest);
    out
}
