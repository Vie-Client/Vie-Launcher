use serde::Serialize;
use std::fs::{self, File};
use std::io;
use std::path::Path;
use zip::ZipArchive;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractReport {
    pub ok: bool,
    pub extracted_files: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn extract_zip(zip_path: &Path, dest_dir: &Path, skip_meta_inf: bool) -> ExtractReport {
    let file = match File::open(zip_path) {
        Ok(f) => f,
        Err(e) => {
            return ExtractReport {
                ok: false,
                extracted_files: 0,
                error: Some(e.to_string()),
            }
        }
    };

    let mut archive = match ZipArchive::new(file) {
        Ok(a) => a,
        Err(e) => {
            return ExtractReport {
                ok: false,
                extracted_files: 0,
                error: Some(e.to_string()),
            }
        }
    };

    if let Err(e) = fs::create_dir_all(dest_dir) {
        return ExtractReport {
            ok: false,
            extracted_files: 0,
            error: Some(e.to_string()),
        };
    }

    let mut extracted = 0usize;
    for i in 0..archive.len() {
        let mut entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        let name = entry.name().to_string();
        if skip_meta_inf && name.starts_with("META-INF/") {
            continue;
        }
        let Some(rel_path) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let out_path = dest_dir.join(rel_path);
        if entry.is_dir() {
            let _ = fs::create_dir_all(&out_path);
        } else {
            if let Some(parent) = out_path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if let Ok(mut out_file) = File::create(&out_path) {
                if io::copy(&mut entry, &mut out_file).is_ok() {
                    extracted += 1;
                }
            }
        }
    }

    ExtractReport {
        ok: true,
        extracted_files: extracted,
        error: None,
    }
}
