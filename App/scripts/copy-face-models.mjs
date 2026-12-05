import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const source = join(dirname(require.resolve("@vladmandic/face-api")), "..", "model");
const target = join(root, "public", "models");

mkdirSync(target, { recursive: true });
for (const name of ["tiny_face_detector_model", "face_landmark_68_model", "face_recognition_model"]) {
  for (const file of [`${name}-weights_manifest.json`, `${name}.bin`]) {
    copyFileSync(join(source, file), join(target, file));
  }
}
