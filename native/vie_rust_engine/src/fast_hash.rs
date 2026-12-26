use rayon::prelude::*;
use serde::Serialize;
use sha1::Sha1;
use sha2::{Digest, Sha512};
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyReport {
    pub ok: bool,
    pub total: usize,
    pub matched: usize,
    pub failed: usize,
    pub mismatches: Vec<String>,
}

fn to_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0F) as usize] as char);
    }
    out
}

pub fn hash_file_hex(path: &Path, algo: &str) -> Result<String, std::io::Error> {
    let mut file = File::open(path)?;
    let mut buf = [0u8; 65536];
    if algo.eq_ignore_ascii_case("sha512") {
        let mut hasher = Sha512::new();
        loop {
            let n = file.read(&mut buf)?;
            if n == 0 {
                break;
            }
            hasher.update(&buf[..n]);
        }
        Ok(to_hex(&hasher.finalize()))
    } else {
        let mut hasher = Sha1::new();
        loop {
            let n = file.read(&mut buf)?;
            if n == 0 {
                break;
            }
            hasher.update(&buf[..n]);
        }
        Ok(to_hex(&hasher.finalize()))
    }
}

pub fn verify_manifest_tsv(manifest_path: &Path, algo: &str) -> VerifyReport {
    let Ok(content) = fs::read_to_string(manifest_path) else {
        return VerifyReport {
            ok: false,
            total: 0,
            matched: 0,
            failed: 0,
            mismatches: Vec::new(),
        };
    };

    let items: Vec<(String, String)> = content
        .lines()
        .filter_map(|line| {
            let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
            let (exp, file_path) = trimmed.split_once('\t')?;
            if exp.is_empty() || file_path.is_empty() {
                return None;
            }
            Some((exp.to_ascii_lowercase(), file_path.to_string()))
        })
        .collect();

    let results: Vec<(bool, String)> = items
        .par_iter()
        .map(|(expected, file_path)| {
            let ok = hash_file_hex(Path::new(file_path), algo)
                .map(|actual| actual == *expected)
                .unwrap_or(false);
            (ok, file_path.clone())
        })
        .collect();

    let mut matched = 0usize;
    let mut mismatches = Vec::new();
    for (ok, p) in results {
        if ok {
            matched += 1;
        } else {
            mismatches.push(p);
        }
    }

    VerifyReport {
        ok: true,
        total: items.len(),
        matched,
        failed: mismatches.len(),
        mismatches,
    }
}
