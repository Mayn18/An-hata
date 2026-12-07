import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const tauriDir = resolve(scriptDir, '..');
const manifestPath = resolve(tauriDir, 'command_manifest.json');
const capabilityPath = resolve(tauriDir, 'capabilities/default.json');
const checkOnly = process.argv.includes('--check');

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (!Array.isArray(manifest.commands) || manifest.commands.length === 0) {
  throw new Error('command_manifest.json must contain a non-empty commands array');
}
if (new Set(manifest.commands).size !== manifest.commands.length) {
  throw new Error('command_manifest.json contains duplicate commands');
}
for (const command of manifest.commands) {
  if (typeof command !== 'string' || !/^[a-z][a-z0-9_]*$/.test(command)) {
    throw new Error(`Invalid Tauri command name: ${command}`);
  }
}

const capabilityText = await readFile(capabilityPath, 'utf8');
const capability = JSON.parse(capabilityText);
if (JSON.stringify(capability.windows) !== JSON.stringify(['main'])) {
  throw new Error('The default capability must remain restricted to the main window');
}

const generatedCapability = {
  ...capability,
  permissions: [
    'core:event:default',
    ...manifest.commands.map((command) => `allow-${command.replaceAll('_', '-')}`),
  ],
};
const generatedText = `${JSON.stringify(generatedCapability, null, 2)}\n`;

if (checkOnly) {
  if (capabilityText !== generatedText) {
    throw new Error('default.json is out of sync; run `npm run tauri:permissions` to regenerate it');
  }
  console.log('Tauri command capability is up to date.');
} else {
  await writeFile(capabilityPath, generatedText);
  console.log('Updated src-tauri/capabilities/default.json from command_manifest.json.');
}
