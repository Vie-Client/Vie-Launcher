mod fast_extract;
mod fast_hash;
mod fps_tuner;
mod nbt_servers;

use std::env;
use std::path::Path;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        println!(r#"{{"ok":false,"error":"missing_command"}}"#);
        std::process::exit(1);
    }

    match args[1].as_str() {
        "--version" => {
            println!(r#"{{"ok":true,"engine":"vie_rust_engine","version":"1.0.0"}}"#);
        }
        "--parse-servers" if args.len() >= 3 => {
            let report = nbt_servers::parse_game_dir_servers(Path::new(&args[2]));
            println!("{}", serde_json::to_string(&report).unwrap_or_else(|_| "{}".into()));
        }
        "--extract-zip" if args.len() >= 4 => {
            let skip_meta = args.iter().any(|a| a == "--skip-meta-inf");
            let report = fast_extract::extract_zip(Path::new(&args[2]), Path::new(&args[3]), skip_meta);
            println!("{}", serde_json::to_string(&report).unwrap_or_else(|_| "{}".into()));
            if !report.ok {
                std::process::exit(2);
            }
        }
        "--verify-hash" if args.len() >= 3 => {
            let mut algo = "sha1";
            let mut i = 3;
            while i < args.len() {
                if args[i] == "--algo" && i + 1 < args.len() {
                    algo = args[i + 1].as_str();
                    i += 1;
                }
                i += 1;
            }
            let report = fast_hash::verify_manifest_tsv(Path::new(&args[2]), algo);
            println!("{}", serde_json::to_string(&report).unwrap_or_else(|_| "{}".into()));
            if !report.ok {
                std::process::exit(2);
            }
        }
        "--tune-fps" if args.len() >= 3 => {
            let game_dir = Path::new(&args[2]);
            let restore = args.iter().any(|a| a == "--restore");
            let inspect = args.iter().any(|a| a == "--inspect");
            let mut preset = "competitive";
            let mut i = 3;
            while i < args.len() {
                if args[i] == "--preset" && i + 1 < args.len() {
                    preset = args[i + 1].as_str();
                    i += 1;
                }
                i += 1;
            }
            let report = if restore {
                fps_tuner::restore_fps_backups(game_dir)
            } else if inspect {
                fps_tuner::inspect_fps_tuning(game_dir)
            } else {
                fps_tuner::tune_game_dir_fps(game_dir, preset)
            };
            println!("{}", serde_json::to_string(&report).unwrap_or_else(|_| "{}".into()));
        }
        _ => {
            println!(r#"{{"ok":false,"error":"unknown_command"}}"#);
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn write_nbt_string(buf: &mut Vec<u8>, s: &str) {
        let len = s.len() as u16;
        buf.extend_from_slice(&len.to_be_bytes());
        buf.extend_from_slice(s.as_bytes());
    }

    #[test]
    fn parses_binary_nbt_servers_dat() {
        let mut nbt = Vec::new();
        nbt.push(10); // root compound
        write_nbt_string(&mut nbt, "");
        nbt.push(9); // list tag
        write_nbt_string(&mut nbt, "servers");
        nbt.push(10); // compound element
        nbt.extend_from_slice(&1i32.to_be_bytes());
        // name
        nbt.push(8);
        write_nbt_string(&mut nbt, "name");
        write_nbt_string(&mut nbt, "DonutSMP");
        // ip
        nbt.push(8);
        write_nbt_string(&mut nbt, "ip");
        write_nbt_string(&mut nbt, "donutsmp.net");
        nbt.push(0); // end element
        nbt.push(0); // end root

        let servers = nbt_servers::parse_servers_dat_bytes(&nbt);
        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].name, "DonutSMP");
        assert_eq!(servers[0].ip, "donutsmp.net");
    }

    #[test]
    fn parses_log_and_options_last_server() {
        let opt = "fov:0.5\nlastServer:donutsmp.net\n";
        assert_eq!(
            nbt_servers::parse_last_server_from_options(opt),
            Some("donutsmp.net".into())
        );
        let log = "[20:00:01] [Render thread/INFO]: Connecting to play.example.net., 25565\n\
                   [20:05:10] [Render thread/INFO]: Connecting to donutsmp.net, 25565\n";
        assert_eq!(
            nbt_servers::parse_latest_server_from_log(log),
            Some("donutsmp.net".into())
        );
    }

    #[test]
    fn tunes_and_restores_fps_options_and_sodium() {
        let dir = std::env::temp_dir().join(format!("vie_rust_fps_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("options.txt"), "enableVsync:true\nmaxFps:60\nfov:0.5\n").unwrap();

        let rep = fps_tuner::tune_game_dir_fps(&dir, "turbo");
        assert!(rep.ok && rep.options_tuned && rep.sodium_tuned && rep.has_backup);
        assert_eq!(rep.configs_tuned.len(), 6);

        let tuned = fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(tuned.contains("enableVsync:false"));
        assert!(tuned.contains("maxFps:260"));
        assert!(tuned.contains("fov:0.5"));
        assert!(tuned.contains("ao:false"));

        let sod = fs::read_to_string(dir.join("config").join("sodium-options.json")).unwrap();
        assert!(sod.contains("use_block_face_culling"));
        assert!(sod.contains("use_no_error_g_l_context"));
        assert!(dir.join("config").join("immediatelyfast.json").exists());
        assert!(dir.join("config").join("entityculling.json").exists());
        assert!(dir.join("config").join("badoptimizations.txt").exists());
        assert!(dir.join("config").join("moreculling.toml").exists());

        let rest = fps_tuner::restore_fps_backups(&dir);
        assert!(rest.restored);
        let orig = fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(orig.contains("enableVsync:true"));
        assert!(!dir.join("config").join("immediatelyfast.json").exists());
        assert!(!dir.join("config").join("moreculling.toml").exists());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn verifies_sha1_and_sha512_hashes() {
        let dir = std::env::temp_dir().join(format!("vie_rust_hash_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let f = dir.join("abc.txt");
        fs::write(&f, "abc").unwrap();

        let h1 = fast_hash::hash_file_hex(&f, "sha1").unwrap();
        assert_eq!(h1, "a9993e364706816aba3e25717850c26c9cd0d89d");

        let h512 = fast_hash::hash_file_hex(&f, "sha512").unwrap();
        assert_eq!(
            h512,
            "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f"
        );

        let _ = fs::remove_dir_all(&dir);
    }
}
