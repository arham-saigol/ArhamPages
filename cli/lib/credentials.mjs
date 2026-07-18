import { spawn } from "node:child_process";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE = "im.arham.pages";
const ACCOUNT = "publishing-token";
const MACOS_KEYCHAIN_HELPER = fileURLToPath(new URL("./macos-keychain.js", import.meta.url));

function configPath() {
  if (process.env.PAGES_CONFIG_DIR) return join(process.env.PAGES_CONFIG_DIR, "credentials.json");
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "ArhamPages", "credentials.json");
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "arham-pages", "credentials.json");
}

function run(command, args, input = "") {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => code === 0
      ? resolve(Buffer.concat(stdout).toString("utf8").trim())
      : reject(new Error(Buffer.concat(stderr).toString("utf8").trim() || `${command} exited with ${code}`)));
    child.stdin.end(input);
  });
}

async function writeMetadata(metadata) {
  const path = configPath();
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${JSON.stringify(metadata, null, 2)}\n`, { mode: 0o600 });
  await chmod(path, 0o600);
}

export async function saveCredentials({ token, baseUrl }) {
  if (process.env.PAGES_PLAINTEXT_CREDENTIALS_FOR_TESTS === "1") {
    await writeMetadata({ version: 1, storage: "file", token, baseUrl });
    return;
  }

  if (process.platform === "win32") {
    const script = "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd();$b=[Text.Encoding]::UTF8.GetBytes($s);$e=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Convert]::ToBase64String($e)";
    const encrypted = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], token);
    await writeMetadata({ version: 1, storage: "dpapi", encrypted, baseUrl });
    return;
  }

  if (process.platform === "darwin") {
    await run("osascript", ["-l", "JavaScript", MACOS_KEYCHAIN_HELPER, "store", SERVICE, ACCOUNT], token);
    await writeMetadata({ version: 1, storage: "keychain", baseUrl });
    return;
  }

  try {
    await run("secret-tool", ["store", "--label=Arham Pages publishing token", "service", SERVICE, "account", ACCOUNT], token);
    await writeMetadata({ version: 1, storage: "secret-service", baseUrl });
  } catch (error) {
    if (process.env.PAGES_ALLOW_PLAINTEXT_CREDENTIALS === "1") {
      await writeMetadata({ version: 1, storage: "file", token, baseUrl });
      return;
    }
    throw new Error(
      "Linux Secret Service is unavailable. Install and unlock secret-tool, or explicitly set PAGES_ALLOW_PLAINTEXT_CREDENTIALS=1 to use a mode 0600 file.",
      { cause: error },
    );
  }
}

export async function loadCredentials() {
  let metadata;
  try {
    metadata = JSON.parse(await readFile(configPath(), "utf8"));
  } catch {
    throw new Error("Run `pages login` first");
  }

  let token;
  if (metadata.storage === "dpapi") {
    const script = "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd();$b=[Convert]::FromBase64String($s);$d=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Text.Encoding]::UTF8.GetString($d)";
    token = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], metadata.encrypted);
  } else if (metadata.storage === "keychain") {
    token = await run("osascript", ["-l", "JavaScript", MACOS_KEYCHAIN_HELPER, "load", SERVICE, ACCOUNT]);
  } else if (metadata.storage === "secret-service") {
    token = await run("secret-tool", ["lookup", "service", SERVICE, "account", ACCOUNT]);
  } else if (metadata.storage === "file") {
    token = metadata.token;
  }
  if (!token) throw new Error("The saved publishing token could not be read. Run `pages login` again");
  return { token, baseUrl: metadata.baseUrl || "https://pages.arham.im" };
}
