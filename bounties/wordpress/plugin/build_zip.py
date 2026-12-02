"""Empaqueta el plugin pasele-codi como ZIP instalable en WordPress.

Uso:
    python build_zip.py

Verifica que la versión coincida en el encabezado, la constante PHP y el
"Stable tag" de readme.txt antes de generar dist/pasele-codi-<version>.zip.
La carpeta raíz del ZIP es "pasele-codi/", como exige WordPress.
"""

from __future__ import annotations

import re
import sys
import zipfile
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent / "pasele-codi"
DIST_DIR = Path(__file__).resolve().parent / "dist"
EXCLUDED_NAMES = {".DS_Store", "Thumbs.db"}
EXCLUDED_SUFFIXES = {".zip", ".log", ".map"}


def read_versions(plugin_dir: Path) -> dict[str, str]:
    main = (plugin_dir / "pasele-codi.php").read_text(encoding="utf-8")
    readme = (plugin_dir / "readme.txt").read_text(encoding="utf-8")

    header = re.search(r"^\s*\*\s*Version:\s*(\S+)", main, re.MULTILINE)
    constant = re.search(r"define\(\s*'PASELE_CODI_VERSION',\s*'([^']+)'\s*\)", main)
    stable = re.search(r"^Stable tag:\s*(\S+)", readme, re.MULTILINE)

    if not (header and constant and stable):
        raise SystemExit("No se encontraron las versiones en pasele-codi.php o readme.txt")

    return {
        "header": header.group(1),
        "constant": constant.group(1),
        "stable": stable.group(1),
    }


def iter_files(plugin_dir: Path):
    for path in sorted(plugin_dir.rglob("*")):
        if not path.is_file():
            continue
        if "__pycache__" in path.parts:
            continue
        if path.name in EXCLUDED_NAMES or path.suffix in EXCLUDED_SUFFIXES:
            continue
        yield path


def build(plugin_dir: Path, dist_dir: Path) -> Path:
    versions = read_versions(plugin_dir)
    if len(set(versions.values())) != 1:
        raise SystemExit(f"Versiones no coinciden: {versions}")
    version = versions["header"]

    dist_dir.mkdir(parents=True, exist_ok=True)
    target = dist_dir / f"pasele-codi-{version}.zip"

    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in iter_files(plugin_dir):
            arcname = Path("pasele-codi") / path.relative_to(plugin_dir)
            archive.write(path, arcname.as_posix())

    return target


def main() -> int:
    target = build(PLUGIN_DIR, DIST_DIR)
    print(f"ZIP generado: {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
