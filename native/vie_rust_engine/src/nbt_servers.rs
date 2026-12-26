use flate2::read::GzDecoder;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedServer {
    pub name: String,
    pub ip: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    pub accept_textures: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServersReport {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_server: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log_latest_server: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log_mtime_ms: Option<u64>,
    pub saved_servers: Vec<SavedServer>,
}

#[derive(Debug, Clone)]
enum NbtVal {
    Byte(i8),
    Short,
    Int(i32),
    Long,
    Float,
    Double,
    ByteArray,
    String(String),
    List(Vec<NbtVal>),
    Compound(HashMap<String, NbtVal>),
    IntArray,
    LongArray,
}

struct Cursor<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Cursor<'a> {
    fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }

    fn read_u8(&mut self) -> Option<u8> {
        let b = *self.data.get(self.pos)?;
        self.pos += 1;
        Some(b)
    }

    fn skip(&mut self, n: usize) -> Option<()> {
        let end = self.pos.checked_add(n)?;
        if end > self.data.len() {
            return None;
        }
        self.pos = end;
        Some(())
    }

    fn read_i16(&mut self) -> Option<i16> {
        let s = self.data.get(self.pos..self.pos + 2)?;
        self.pos += 2;
        Some(i16::from_be_bytes([s[0], s[1]]))
    }

    fn read_i32(&mut self) -> Option<i32> {
        let s = self.data.get(self.pos..self.pos + 4)?;
        self.pos += 4;
        Some(i32::from_be_bytes([s[0], s[1], s[2], s[3]]))
    }

    fn read_string(&mut self) -> Option<String> {
        let len = self.read_i16()? as u16 as usize;
        let s = self.data.get(self.pos..self.pos + len)?;
        self.pos += len;
        Some(String::from_utf8_lossy(s).into_owned())
    }

    fn read_payload(&mut self, tag: u8) -> Option<NbtVal> {
        match tag {
            1 => Some(NbtVal::Byte(self.read_u8()? as i8)),
            2 => {
                self.skip(2)?;
                Some(NbtVal::Short)
            }
            3 => Some(NbtVal::Int(self.read_i32()?)),
            4 => {
                self.skip(8)?;
                Some(NbtVal::Long)
            }
            5 => {
                self.skip(4)?;
                Some(NbtVal::Float)
            }
            6 => {
                self.skip(8)?;
                Some(NbtVal::Double)
            }
            7 => {
                let len = self.read_i32()?.max(0) as usize;
                self.skip(len)?;
                Some(NbtVal::ByteArray)
            }
            8 => Some(NbtVal::String(self.read_string()?)),
            9 => {
                let elem_tag = self.read_u8()?;
                let len = self.read_i32()?.max(0) as usize;
                let mut items = Vec::with_capacity(len.min(1024));
                for _ in 0..len {
                    items.push(self.read_payload(elem_tag)?);
                }
                Some(NbtVal::List(items))
            }
            10 => {
                let mut map = HashMap::new();
                loop {
                    let child_tag = self.read_u8()?;
                    if child_tag == 0 {
                        break;
                    }
                    let name = self.read_string()?;
                    let val = self.read_payload(child_tag)?;
                    map.insert(name, val);
                }
                Some(NbtVal::Compound(map))
            }
            11 => {
                let len = self.read_i32()?.max(0) as usize;
                self.skip(len.checked_mul(4)?)?;
                Some(NbtVal::IntArray)
            }
            12 => {
                let len = self.read_i32()?.max(0) as usize;
                self.skip(len.checked_mul(8)?)?;
                Some(NbtVal::LongArray)
            }
            _ => None,
        }
    }
}

pub fn parse_servers_dat_bytes(raw: &[u8]) -> Vec<SavedServer> {
    let owned;
    let bytes = if raw.len() >= 2 && raw[0] == 0x1F && raw[1] == 0x8B {
        let mut decoder = GzDecoder::new(raw);
        let mut buf = Vec::new();
        if decoder.read_to_end(&mut buf).is_err() {
            return Vec::new();
        }
        owned = buf;
        owned.as_slice()
    } else {
        raw
    };

    let mut cur = Cursor::new(bytes);
    let Some(root_tag) = cur.read_u8() else {
        return Vec::new();
    };
    if root_tag != 10 {
        return Vec::new();
    }
    let _ = cur.read_string();
    let Some(NbtVal::Compound(root)) = cur.read_payload(10) else {
        return Vec::new();
    };
    let Some(NbtVal::List(list)) = root.get("servers") else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for entry in list {
        if let NbtVal::Compound(map) = entry {
            let ip = match map.get("ip") {
                Some(NbtVal::String(s)) if !s.trim().is_empty() => s.trim().to_string(),
                _ => continue,
            };
            let name = match map.get("name") {
                Some(NbtVal::String(s)) if !s.trim().is_empty() => s.trim().to_string(),
                _ => ip.clone(),
            };
            let icon = match map.get("icon") {
                Some(NbtVal::String(s)) if !s.trim().is_empty() => {
                    if s.starts_with("data:image/") {
                        Some(s.clone())
                    } else {
                        Some(format!("data:image/png;base64,{}", s.trim()))
                    }
                }
                _ => None,
            };
            let accept_textures = match map.get("acceptTextures") {
                Some(NbtVal::Byte(v)) => Some(*v != 0),
                Some(NbtVal::Int(v)) => Some(*v != 0),
                _ => None,
            };
            out.push(SavedServer {
                name,
                ip,
                icon,
                accept_textures,
            });
        }
    }
    out
}

pub fn parse_last_server_from_options(options_text: &str) -> Option<String> {
    for line in options_text.lines() {
        if let Some(rest) = line.strip_prefix("lastServer:") {
            let val = rest.trim();
            if !val.is_empty() {
                return Some(val.to_string());
            }
        }
    }
    None
}

pub fn parse_latest_server_from_log(log_text: &str) -> Option<String> {
    let mut found: Option<String> = None;
    for line in log_text.lines() {
        if let Some(idx) = line.find("Connecting to ") {
            let rest = &line[idx + "Connecting to ".len()..];
            let mut parts = rest.split(',');
            if let Some(host_raw) = parts.next() {
                let host = host_raw.trim().trim_end_matches('.');
                if !host.is_empty() && !host.contains(' ') {
                    let port_opt = parts.next().and_then(|p| {
                        p.trim()
                            .split_whitespace()
                            .next()
                            .and_then(|n| n.parse::<u16>().ok())
                    });
                    let addr = match port_opt {
                        Some(25565) | None => host.to_string(),
                        Some(port) => format!("{}:{}", host, port),
                    };
                    found = Some(addr);
                }
            }
        }
    }
    found
}

pub fn parse_game_dir_servers(game_dir: &Path) -> ServersReport {
    let saved_servers = fs::read(game_dir.join("servers.dat"))
        .map(|b| parse_servers_dat_bytes(&b))
        .unwrap_or_default();

    let last_server = fs::read_to_string(game_dir.join("options.txt"))
        .ok()
        .and_then(|t| parse_last_server_from_options(&t));

    let log_path = game_dir.join("logs").join("latest.log");
    let log_mtime_ms = fs::metadata(&log_path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64);

    let log_latest_server = fs::read_to_string(&log_path)
        .ok()
        .and_then(|t| parse_latest_server_from_log(&t));

    ServersReport {
        ok: true,
        last_server,
        log_latest_server,
        log_mtime_ms,
        saved_servers,
    }
}
