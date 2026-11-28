"""Build a private Cloudflare delivery from immutable Git and editorial inputs."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path, PurePosixPath
from zipfile import ZipFile


REPOSITORY = Path(__file__).resolve().parent.parent
BASE_ARCHIVE_SHA = "dcd66868ca056acd07993edb6fb7dcc44b3e10c5640482256f2455e4d783ab29"
CATALOGUE = "essai-stitch-v5-famille/catalogue/"
REGISTRY = CATALOGUE + "recipes.js"
SHELL = "essai-stitch-v7/pwa-shell.js"
WORKER = "pwa-sw.js"
NATIVE = "essai-stitch-v5-famille/index.html"
RUNTIME_ROOTS = ("essai-stitch-v7/", "essai-stitch-v5-famille/", "essai-v6-preview/assets/v6/")
PUBLIC_ROOTS = (".nojekyll", "index.html", WORKER)
CONFIG = ("scripts/cloudflare/worker.mjs", "scripts/cloudflare/wrangler.jsonc")
SHA_256 = re.compile(r"[0-9a-f]{64}")
WEBP = re.compile(re.escape(CATALOGUE) + r"images/[0-9a-f]{64}\.webp")
RECIPES = re.compile(rb"(window\.DobbyIntegratedRecipes = )(\[.*\])(?=;\r?\n)")


def digest(value):
    return hashlib.sha256(value).hexdigest()


def read_git(commit, paths):
    references = "".join(f"{commit}:{path}\n" for path in paths)
    result = subprocess.run(["git", "cat-file", "--batch"], cwd=REPOSITORY, input=references.encode(),
                            capture_output=True, check=True).stdout
    blobs = {}
    cursor = 0
    for path in paths:
        end = result.index(b"\n", cursor)
        head = result[cursor:end].split()
        if len(head) != 3 or head[1] != b"blob":
            raise ValueError(f"Fichier Git versionné introuvable : {path}")
        start, size = end + 1, int(head[2])
        blobs[path] = result[start:start + size]
        cursor = start + size + 1
    if cursor != len(result):
        raise ValueError("Réponse Git incomplète.")
    return blobs


def allowed(path):
    parts = PurePosixPath(path).parts
    return (
        path == "/".join(parts)
        and not any(part.startswith(".") or part in {"tests", "node_modules"} for part in parts)
        and path.startswith(RUNTIME_ROOTS)
        and "\\" not in path
    ) or path in PUBLIC_ROOTS


def private_catalogue(archive_path):
    if digest(archive_path.read_bytes()) != BASE_ARCHIVE_SHA:
        raise ValueError("L’archive privée ne correspond pas à la projection de recette approuvée.")
    with ZipFile(archive_path) as archive:
        base = json.loads(archive.read("candidate-manifeste.json"))["files"]
        images = {path for path in base if WEBP.fullmatch(path)}
        if len(images) != 2105 or REGISTRY not in base:
            raise ValueError("Inventaire éditorial inattendu.")
        def approved(path):
            return path == REGISTRY or path in images
        ignored = {"essai-stitch-v7/.gitignore"}
        if any(not allowed(path) or (path.startswith(CATALOGUE) and not approved(path)) for path in base if path not in ignored):
            raise ValueError("L’archive contient un chemin hors du périmètre de diffusion.")
        if any(not SHA_256.fullmatch(checksum) for checksum in base.values()):
            raise ValueError("Empreinte invalide dans l’archive de référence.")
        editorial = {path: archive.read(f"runtime/{path}") for path in sorted([*images, REGISTRY])}
    for path, content in editorial.items():
        expected = base[path]
        if digest(content) != expected:
            raise ValueError("Octets éditoriaux différents de l’archive approuvée.")
        if path in images and (expected != PurePosixPath(path).stem or content[:4] != b"RIFF" or content[8:12] != b"WEBP"):
            raise ValueError("Image éditoriale non adressée par son empreinte WebP.")
    return [path for path in base if path not in ignored and not approved(path)], editorial


def apply_access_policy(source, suffix):
    credentials = b"cache: 'reload', credentials: 'omit', mode: 'same-origin',"
    if source.count(credentials) != 1:
        raise ValueError("Politique de précache Git inattendue.")
    worker = source.replace(credentials, credentials.replace(b"'omit'", b"'same-origin'"), 1)
    worker, substitutions = re.subn(rb"(?m)^const VERSION = '([0-9a-f]{24})';$",
                                    lambda m: b"const VERSION = '" + m[1] + b"-" + suffix.encode() + b"';", worker)
    if substitutions != 1:
        raise ValueError("Version Git du service worker introuvable.")
    return worker


def clarify_weight_base(registry, correction):
    """Record the approved weight basis without changing labels, IDs or quantities."""
    match = RECIPES.search(registry)
    if match is None:
        raise ValueError("Registre éditorial illisible.")
    document = json.loads(correction)
    if document.get("base_registry") != digest(registry):
        raise ValueError("Le visa éditorial porte sur un autre registre.")
    recipes = json.loads(match[2])
    by_id = {item["id"]:item for item in recipes}
    seen = set()
    for edit in document["edits"]:
        key, label = edit["recipe"], edit["ingredient"]
        identified = (key, label)
        if identified in seen:
            raise ValueError("Clarification éditoriale dupliquée.")
        seen.add(identified)
        recipe = by_id[key]
        matches = [index for index,row in enumerate(recipe["ingredients"]) if row[0] == label and row[2] == "g"]
        if len(matches) != 1:
            raise ValueError("Ingrédient ou unité non confirmés dans le registre.")
        details = recipe["importDetails"]
        ingredient_id = details["ingredientIds"][matches[0]]
        weights = details.setdefault("ingredientWeightBases", {})
        if ingredient_id in weights:
            raise ValueError("Base de poids déjà enregistrée.")
        weights[ingredient_id] = "dry"
    updated = json.dumps(recipes, ensure_ascii=False, separators=(",", ":")).encode()
    return registry[:match.start(2)] + updated + registry[match.end(2):]


def restrict_output(directory):
    directory.mkdir(mode=0o700)
    if Path.home().drive:
        result = subprocess.run(["whoami", "/user", "/fo", "csv", "/nh"], capture_output=True, check=True)
        match = re.search(rb"S-1-[0-9-]+", result.stdout)
        if match is None:
            raise ValueError("Impossible de restreindre le dossier Windows à l’opérateur.")
        subprocess.run(["icacls", str(directory), "/inheritance:r", "/grant:r",
                        f"*{match[0].decode()}:(OI)(CI)F"], capture_output=True, check=True)


def make(commit, archive, output, suffix, editorial_correction):
    if len(commit) != 40 or not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Utiliser le SHA complet à sceller.")
    if not re.fullmatch(r"cf-access-[a-z0-9-]{1,28}", suffix):
        raise ValueError("Suffixe Cloudflare invalide.")
    if any((parent / ".git").exists() for parent in (output, *output.parents)):
        raise ValueError("Le dossier de livraison privée doit rester hors Git.")

    runtime, editorial = private_catalogue(archive)
    applied_correction = editorial_correction.read_bytes() if editorial_correction else None
    if applied_correction is not None:
        editorial[REGISTRY] = clarify_weight_base(editorial[REGISTRY], applied_correction)
    inventory = "scripts/cloudflare/extra-runtime.json"
    extras = json.loads(read_git(commit, [inventory])[inventory])
    if not isinstance(extras, list) or any(not allowed(path) or path.startswith(CATALOGUE) for path in extras):
        raise ValueError("Périmètre des ressources additionnelles invalide.")
    blobs = read_git(commit, [*sorted(set(runtime + extras)), *CONFIG])
    settings = {path: blobs.pop(path) for path in CONFIG}
    blobs[WORKER] = apply_access_policy(blobs[WORKER], suffix)
    launch_marker = b"const PRIVATE_DOBBY_LAUNCH = false;"
    if blobs[NATIVE].count(launch_marker) != 1:
        raise ValueError("Marqueur de diffusion familiale introuvable.")
    blobs[NATIVE] = blobs[NATIVE].replace(launch_marker, b"const PRIVATE_DOBBY_LAUNCH = true;", 1)
    blobs.update(editorial)
    required_manifest = b'crossorigin="use-credentials"'
    for path in ["index.html", *(f"essai-stitch-v7/{page}.html" for page in ("index", "famille", "traverse", "missions"))]:
        if required_manifest not in blobs[path]:
            raise ValueError(f"Lien de manifeste Access incomplet : {path}")

    restrict_output(output)
    for path, content in sorted(blobs.items()):
        file = output / "assets" / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(content)
    for path, content in settings.items():
        (output / PurePosixPath(path).name).write_bytes(content)

    declared = {
        "git": commit,
        "archive_source_sha256": BASE_ARCHIVE_SHA,
        "clarification_editoriale_sha256": digest(applied_correction) if applied_correction is not None else None,
        "cloudflare_suffix": suffix,
        "fichiers": {path: digest(content) for path, content in sorted(blobs.items())},
        "configuration": {PurePosixPath(path).name: digest(content) for path, content in settings.items()},
    }
    (output / "livraison.json").write_bytes((json.dumps(declared, ensure_ascii=False, indent=2) + "\n").encode())
    verify(output)
    print(f"Livraison privée : {len(blobs)} fichiers, SHA-256 manifeste {digest((output / 'livraison.json').read_bytes())}")


def verify(output):
    manifest = json.loads((output / "livraison.json").read_bytes())
    files = {item.relative_to(output / "assets").as_posix(): item
             for item in (output / "assets").rglob("*") if item.is_file()}
    if files.keys() != manifest["fichiers"].keys():
        raise ValueError("Inventaire des ressources assemblées incomplet.")
    for path, file in files.items():
        if file.is_symlink() or digest(file.read_bytes()) != manifest["fichiers"][path]:
            raise ValueError(f"Ressource assemblée incohérente : {path}")
    for path, expected in manifest["configuration"].items():
        if digest((output / path).read_bytes()) != expected:
            raise ValueError(f"Configuration de publication incohérente : {path}")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", required=True, type=Path)
    cli.add_argument("--commit")
    cli.add_argument("--archive", type=Path)
    cli.add_argument("--editorial-correction", type=Path)
    cli.add_argument("--suffix", default="cf-access-final")
    cli.add_argument("--verify", action="store_true")
    options = cli.parse_args()
    if options.verify:
        verify(options.output.resolve(strict=True))
        print("Empreintes et inventaire conformes au manifeste.")
    elif options.commit and options.archive:
        make(options.commit, options.archive, options.output.resolve(), options.suffix, options.editorial_correction)
    else:
        cli.error("--commit et --archive requis pour construire.")
