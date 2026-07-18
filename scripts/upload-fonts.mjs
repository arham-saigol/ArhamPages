import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mode = process.argv.includes("--remote") ? "--remote" : "--local";
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const fonts = [
  ["fonts/CommitMonoV143/CommitMono-400-Italic.otf", "CommitMono-400-Italic.otf", "font/otf"],
  ["fonts/CommitMonoV143/CommitMono-400-Regular.otf", "CommitMono-400-Regular.otf", "font/otf"],
  ["fonts/CommitMonoV143/CommitMono-700-Italic.otf", "CommitMono-700-Italic.otf", "font/otf"],
  ["fonts/CommitMonoV143/CommitMono-700-Regular.otf", "CommitMono-700-Regular.otf", "font/otf"],
  ["fonts/plantin-mt-pro/PlantinMTProBold.TTF", "PlantinMTProBold.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProBoldIt.TTF", "PlantinMTProBoldIt.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProCnBd.TTF", "PlantinMTProCnBd.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProLight.TTF", "PlantinMTProLight.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProLightIt.TTF", "PlantinMTProLightIt.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProRg.TTF", "PlantinMTProRg.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProRgIt.TTF", "PlantinMTProRgIt.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProSemiBdIt.TTF", "PlantinMTProSemiBdIt.TTF", "font/ttf"],
  ["fonts/plantin-mt-pro/PlantinMTProSmBd.TTF", "PlantinMTProSmBd.TTF", "font/ttf"],
];

function run(args) {
  return new Promise((resolvePromise, reject) => {
    const wrangler = resolve(root, "node_modules", "wrangler", "bin", "wrangler.js");
    const child = spawn(process.execPath, [wrangler, ...args.slice(1)], { cwd: root, stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise() : reject(new Error(`wrangler exited with ${code}`)));
  });
}

for (const [source, filename, contentType] of fonts) {
  process.stdout.write(`Uploading ${filename}\n`);
  await run([
    "wrangler",
    "r2",
    "object",
    "put",
    `arham-pages-content/system/fonts/${filename}`,
    "--file",
    resolve(root, source),
    "--content-type",
    contentType,
    mode,
  ]);
}
