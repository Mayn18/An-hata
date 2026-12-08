use std::collections::BTreeSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn main() {
    let manifest_dir =
        PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("manifest directory"));
    let manifest_path = manifest_dir.join("command_manifest.json");
    let capability_path = manifest_dir.join("capabilities/default.json");
    println!("cargo:rerun-if-changed={}", manifest_path.display());
    println!("cargo:rerun-if-changed={}", capability_path.display());

    let manifest_text = fs::read_to_string(&manifest_path).expect("read command manifest");
    let manifest: serde_json::Value =
        serde_json::from_str(&manifest_text).expect("parse command manifest");
    let commands = manifest["commands"]
        .as_array()
        .expect("command manifest must contain a commands array")
        .iter()
        .map(|command| {
            command
                .as_str()
                .expect("command names must be strings")
                .to_owned()
        })
        .collect::<Vec<_>>();
    if commands.is_empty() {
        panic!("command manifest must contain at least one command");
    }

    let mut command_set = BTreeSet::new();
    for command in &commands {
        if command.is_empty()
            || !command.chars().all(|character| {
                character.is_ascii_lowercase() || character.is_ascii_digit() || character == '_'
            })
            || !command
                .chars()
                .next()
                .is_some_and(|character| character.is_ascii_lowercase())
        {
            panic!("invalid Tauri command name in command manifest: {command}");
        }
        if !command_set.insert(command.clone()) {
            panic!("duplicate Tauri command in command manifest: {command}");
        }
    }

    validate_capability(&capability_path, &command_set);
    write_runtime_handler(&commands);

    // tauri-build requires static command names; this build-script process exits after generation.
    let command_names: Vec<&'static str> = commands
        .iter()
        .map(|command| Box::leak(command.clone().into_boxed_str()) as &'static str)
        .collect();
    let command_names: &'static [&'static str] = Box::leak(command_names.into_boxed_slice());

    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(command_names)),
    )
    .expect("failed to run tauri-build");
}

fn validate_capability(path: &Path, commands: &BTreeSet<String>) {
    let capability_text = fs::read_to_string(path).expect("read default Tauri capability");
    let capability: serde_json::Value =
        serde_json::from_str(&capability_text).expect("parse default Tauri capability");
    let windows = capability["windows"]
        .as_array()
        .expect("default capability must list its windows");
    if windows.len() != 1 || windows[0].as_str() != Some("main") {
        panic!("the default command capability must be restricted to the main window");
    }

    let permissions = capability["permissions"]
        .as_array()
        .expect("default capability must list permissions");
    let actual: BTreeSet<String> = permissions
        .iter()
        .map(|permission| {
            permission
                .as_str()
                .expect("permission identifiers must be strings")
                .to_owned()
        })
        .collect();
    if actual.len() != permissions.len() {
        panic!("default capability contains duplicate permission identifiers");
    }

    let mut expected = BTreeSet::from(["core:event:default".to_owned()]);
    expected.extend(
        commands
            .iter()
            .map(|command| format!("allow-{}", command.replace('_', "-"))),
    );
    if actual != expected {
        let missing: Vec<_> = expected.difference(&actual).collect();
        let unexpected: Vec<_> = actual.difference(&expected).collect();
        panic!(
            "default capability does not match command manifest; missing: {missing:?}; unexpected: {unexpected:?}"
        );
    }
}

fn write_runtime_handler(commands: &[String]) {
    let command_list = commands.join(",\n    ");
    let source = format!(
        "macro_rules! app_command_handler {{\n    () => {{\n        tauri::generate_handler![\n            {command_list}\n        ]\n    }};\n}}\n"
    );
    let output_dir = PathBuf::from(env::var_os("OUT_DIR").expect("build output directory"));
    fs::create_dir_all(&output_dir).expect("create build output directory");
    fs::write(output_dir.join("app_command_handler.rs"), source)
        .expect("write runtime command handler");
}
