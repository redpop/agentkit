#!/usr/bin/env python3
"""Read-only config checks for a JavaScript project: check.py [project-dir].

Prints the inventory, one FINDING block per problem, and what was not checked. Never writes to
the project, never uses the network, never prints a credential. Exits 0 when it ran.
"""
import json
import os
import re
import shlex
import subprocess
import sys

SKIP_DIRS = {"node_modules", "bower_components"}
DEP_FIELDS = ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies")
# Command -> packages that provide it. Task runners (turbo, nx, bun, npm run) are not listed: they
# start other scripts, which are checked on their own.
BINARIES = {
    "eslint": ("eslint",), "biome": ("@biomejs/biome",), "oxlint": ("oxlint",),
    "prettier": ("prettier",), "vitest": ("vitest",), "jest": ("jest", "jest-cli"),
    "mocha": ("mocha",), "playwright": ("@playwright/test", "playwright"),
    "cypress": ("cypress",), "tsc": ("typescript",), "next": ("next",),
}
# Code configs that the skill reads itself: check.py lists them, SKILL.md says what to look for.
READ_CONFIGS = re.compile(r"(?:(next|astro|vite|tailwind|postcss)\.config|(?:src/)?(middleware))"
                          r"\.[cm]?[jt]s$")
LOCKFILES = {
    "package-lock.json": "npm", "npm-shrinkwrap.json": "npm", "pnpm-lock.yaml": "pnpm",
    "yarn.lock": "yarn", "bun.lock": "bun", "bun.lockb": "bun",
}
STRICT_JSON = {"biome.json", "vercel.json", ".prettierrc.json", "lerna.json"}
JSONC = re.compile(r"(tsconfig(\..+)?\.json|biome\.jsonc|turbo\.jsonc?|nx\.json|"
                   r"\.eslintrc\.json|\.oxlintrc\.jsonc?)$")
YAML = {"pnpm-workspace.yaml", ".prettierrc", ".prettierrc.yaml", ".prettierrc.yml"}
SINGLETONS = {"react", "react-dom", "vue", "@vue/runtime-core", "svelte", "solid-js", "rxjs",
              "zustand"}
# Newest TypeScript target whose syntax and built-ins each Node major has in full.
NODE_TARGET = ((26, 2025), (24, 2025), (22, 2024), (20, 2023), (18, 2022), (16, 2021), (14, 2020))

findings, notes = [], {}


def find(severity, file, found, why, fix):
    findings.append((severity, file, found, why, fix))


def note(file, text):
    if file not in notes.setdefault(text, []):
        notes[text].append(file)


def short(names, limit=4):
    names = list(names)
    rest = len(names) - limit
    return ", ".join(names[:limit]) + (f" and {rest} more" if rest > 0 else "")


def text_of(path):
    with open(path, encoding="utf-8-sig", errors="replace") as handle:
        return handle.read()


def strip_jsonc(text):
    """Drop comments, then trailing commas, leaving string literals alone."""
    string = r'("(?:\\.|[^"\\])*")'
    text = re.sub(string + r"|//[^\n]*|/\*.*?\*/", lambda m: m[1] or " ", text, flags=re.S)
    return re.sub(string + r"|,(?=\s*[}\]])", lambda m: m[1] or "", text)


def yaml_packages(text):
    """Only the `packages` list of a pnpm-workspace.yaml, for a python3 without PyYAML."""
    flow = re.search(r"^packages:\s*\[([^\]]*)\]", text, re.M)
    if flow:
        return {"packages": [p for p in re.split(r"[\s,'\"]+", flow[1]) if p]}
    block = re.search(r"^packages:[^\n]*\n((?:[ \t]*(?:-.*|#.*)?\n?)*)", text, re.M)
    lines = re.findall(r"^\s*-\s*(.+?)\s*(?:\s#.*)?$", block[1], re.M) if block else []
    return {"packages": [line.strip("'\"") for line in lines]}


def load(path):
    """Parse a config file as the format its tool reads. Returns None if it is absent or broken."""
    name = os.path.basename(path)
    if not os.path.isfile(path):
        return None
    text = text_of(path)
    try:
        if name in YAML:
            if name == ".prettierrc" and text.lstrip().startswith("{"):
                try:
                    return json.loads(strip_jsonc(text))
                except ValueError:
                    pass
            try:
                import yaml
            except ImportError:
                note(rel(path), "YAML syntax and catalogs (python3 has no PyYAML)")
                return yaml_packages(text)
            try:
                return yaml.safe_load(text) or {}
            except yaml.YAMLError as error:
                raise ValueError(" ".join(str(error).split())) from None
        return json.loads(strip_jsonc(text) if JSONC.match(name) else text)
    except ValueError as error:
        find("critical", rel(path), f"does not parse: {error}", "The tool that reads it fails.",
             "Correct the syntax.")
        return None


def rel(path):
    return os.path.relpath(path, ROOT)


def table(value):
    return value if isinstance(value, dict) else {}


def workspace_globs(folder):
    """Workspace patterns of a folder, or [] if it is not a workspace root."""
    globs = table(load(os.path.join(folder, "package.json"))).get("workspaces")
    globs = table(globs).get("packages") if isinstance(globs, dict) else globs
    for name in ("pnpm-workspace.yaml", "lerna.json"):
        globs = globs or table(load(os.path.join(folder, name))).get("packages")
    return [g for g in globs if isinstance(g, str)] if isinstance(globs, list) else []


def glob_regex(pattern):
    pattern = re.sub(r"^\./|/$", "", pattern)
    parts = re.split(r"(\*\*/|/\*\*$|\*\*|\*|\{[^}]*\})", pattern)
    known = {"**/": "(?:.*/)?", "/**": "(?:/.*)?", "**": ".*", "*": "[^/]*"}
    return re.compile("".join(
        known.get(p) or ("(?:" + "|".join(map(re.escape, p[1:-1].split(","))) + ")"
                         if p.startswith("{") else re.escape(p)) for p in parts) + "$")


def members(folder, globs):
    keep = [glob_regex(g) for g in globs if not g.startswith("!")]
    drop = [glob_regex(g[1:]) for g in globs if g.startswith("!")]
    result = []
    for path, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
        name = os.path.relpath(path, folder)
        if "package.json" in files and any(r.match(name) for r in keep) \
                and not any(r.match(name) for r in drop):
            result.append(path)
    return result


def workspace_root(start):
    """The workspace root that contains `start`; `start` itself if there is none."""
    folder = start
    while not os.path.exists(os.path.join(folder, ".git")):
        folder = os.path.dirname(folder)
        if folder == os.path.dirname(folder) or folder == os.path.expanduser("~"):
            break
        globs = workspace_globs(folder)
        if globs and start in members(folder, globs):
            return folder
    return start


class Package:
    def __init__(self, path):
        self.path = path
        self.json = table(load(os.path.join(path, "package.json")))
        self.files = sorted(f for f in os.listdir(path) if os.path.isfile(os.path.join(path, f)))
        self.deps = {}
        for field in reversed(DEP_FIELDS):
            self.deps.update(table(self.json.get(field)))
        scripts = table(self.json.get("scripts"))
        self.scripts = {k: v for k, v in scripts.items() if isinstance(v, str)}

    def file(self, name):
        return rel(os.path.join(self.path, name))

    def installed(self, name):
        """A path below node_modules of the package or of the workspace root, if present."""
        for base in (self.path, ROOT):
            path = os.path.join(base, "node_modules", name)
            if os.path.exists(path):
                return path
        return None

    def provides(self, names):
        for deps in (self.deps, root_package.deps):
            aliases = {v[4:].rsplit("@", 1)[0] for v in deps.values()
                       if isinstance(v, str) and v.startswith("npm:")}
            if any(n in deps or n in aliases for n in names):
                return True
        return self.json.get("name") in names or any(self.installed(n) for n in names)

    def major(self, name):
        """Major version of a dependency from its range or catalog entry, else as installed."""
        spec = resolve(name, self.deps.get(name) or root_package.deps.get(name))
        match = re.match(r"(?:npm:.+@)?[\^~=v]*(\d+)", spec or "")
        if match:
            return int(match[1])
        path = self.installed(os.path.join(name, "package.json"))
        version = table(load(path)).get("version", "") if path else ""
        if version:
            return int(version.split(".")[0])
        if spec:
            note(self.file("package.json"),
                 f"checks that depend on the {name} version (`{spec}`, not installed)")
        return None


def resolve(name, spec):
    if not isinstance(spec, str) or not spec.startswith("catalog:"):
        return spec if isinstance(spec, str) else None
    label = spec[8:].strip() or "default"
    workspaces = table(root_package.json.get("workspaces"))
    for source in (WORKSPACE_YAML, workspaces, root_package.json):
        chosen = table(table(source.get("catalogs")).get(label))
        if label == "default":
            chosen = {**chosen, **table(source.get("catalog"))}
        if name in chosen:
            return str(chosen[name])
    return spec


def commands(script):
    """The commands of a package.json script as word lists, without environment prefixes."""
    lexer = shlex.shlex(script, posix=True, punctuation_chars=True)
    lexer.whitespace_split, lexer.commenters = True, ""
    current, result = [], []
    try:
        for word in list(lexer) + [";"]:
            if word and set(word) <= set("&|;()"):
                while current and (current[0] in ("env", "cross-env") or
                                   re.match(r"\w+=", current[0])):
                    current.pop(0)
                if current:
                    result.append(current)
                current = []
            else:
                current.append(word)
    except ValueError:
        return []
    return result


def check_scripts(package):
    for name, script in package.scripts.items():
        for words in commands(script):
            owners = BINARIES.get(words[0])
            # Never the whole script: it may hold a credential, as in `TOKEN=... next lint`.
            command = " ".join(words[:2] if words[0] == "next" else words[:1])
            shown = f'script "{name}" runs `{command}`'
            if words[:2] == ["next", "lint"] and (package.major("next") or 0) >= 16:
                find("high", package.file("package.json"), shown,
                     "Next.js 16 removed the `next lint` command.",
                     "Call the linter directly, for example `eslint .` or `biome check`.")
            elif owners and not package.provides(owners) and \
                    not package.installed(os.path.join(".bin", words[0])):
                find("high", package.file("package.json"), shown,
                     f"`{words[0]}` is a dependency of neither this package nor the workspace root,"
                     " so the script fails after a fresh install.",
                     f"Add `{owners[0]}` to devDependencies, or remove the script.")


def check_typescript(packages):
    users = [p.file("tsconfig.json") for p in packages if "tsconfig.json" in p.files]
    if users and not any(p.provides(("typescript", "@typescript/native-preview"))
                         for p in workspace):
        find("medium", short(users), "tsconfig.json, but no `typescript` dependency anywhere",
             "Nothing in the project can type-check it at a pinned version.",
             "Add `typescript` to devDependencies.")


def check_eslintrc(package):
    old = [f for f in package.files if re.match(r"\.eslintrc(\.(c?js|json|ya?ml))?$", f)]
    old += ["package.json"] if "eslintConfig" in package.json else []
    if old and (package.major("eslint") or 0) >= 10:
        flat = any(f.startswith("eslint.config.") for f in package.files + root_package.files)
        find("medium" if flat else "high", package.file(old[0]), "eslintrc config with ESLint 10+",
             "ESLint 10 ignores this format" + ("." if flat else " and there is no eslint.config.*"
                                                " file, so linting fails."),
             "Delete it once its rules are in eslint.config.*." if flat else
             "Migrate it to eslint.config.js.")


def run(command, cwd):
    try:
        done = subprocess.run(command, cwd=cwd, capture_output=True, text=True, timeout=60)
        return done.stdout + done.stderr
    except (OSError, subprocess.TimeoutExpired):
        return None


def check_with_tools(package):
    """Ask the project's own tsc and biome whether they accept their config."""
    for name in package.files:
        path = os.path.join(package.path, name)
        if re.match(r"tsconfig(\..+)?\.json$", name) and load(path) is not None:
            tsc = package.installed(".bin/tsc")
            output = run([tsc, "--showConfig", "-p", path], package.path) if tsc else None
            if output is None:
                note(rel(path), "option names and values (tsc is not installed)")
            for error in re.findall(r"error (TS\d+: .+)", output or ""):
                # `extends` of a file that a framework generates, such as .svelte-kit/tsconfig.json.
                if re.match(r"TS5083: .*/\.[\w-]+/[^/]+'", error):
                    note(rel(path), "options (it extends a generated file that does not exist yet:"
                         " run the framework's sync or prepare step first)")
                    continue
                # TS18002/TS18003: no input files, which is normal for shared and solution configs.
                if not error.startswith(("TS18002", "TS18003")):
                    find("high", rel(path), error, "tsc rejects this config.", "Correct it.")
        if name in ("biome.json", "biome.jsonc") and load(path) is not None:
            biome = package.installed(".bin/biome")
            output = run([biome, "check", "--colors=off", "package.json"],
                         package.path) if biome else None
            if output is None:
                note(rel(path), "option names and values (biome is not installed)")
            for error in re.findall(r"biome\.jsonc?(?::\d+)* (?:deserialize|parse) .*?\n\s*\n\s*"
                                    r"[×✖] (.+)", output or ""):
                find("high", rel(path), error, "Biome rejects this config.", "Correct it.")
        if name in {".oxlintrc.json", ".oxlintrc.jsonc", "turbo.json", "turbo.jsonc", "nx.json",
                    "vercel.json", ".prettierrc", ".prettierrc.json", ".prettierrc.yaml",
                    ".prettierrc.yml", "pnpm-workspace.yaml", "lerna.json"}:
            if load(path) is not None:
                note(rel(path), "option names and values (syntax only)")


def option(words, *names):
    return next((words[i + 1] for i, w in enumerate(words[:-1]) if w in names), None)


def tsc_projects(package, words):
    """The tsconfig files a tsc command compiles, as far as they exist."""
    if words[1:2] and words[1] in ("-b", "--build"):
        names = [w for w in words[2:] if not w.startswith("-")]
    else:
        names = [option(words, "-p", "--project")]
    for name in names or [None]:
        path = os.path.normpath(os.path.join(package.path, name or "tsconfig.json"))
        path = os.path.join(path, "tsconfig.json") if os.path.isdir(path) else path
        if os.path.isfile(path):
            yield path


def compiler_options(package, path):
    """The resolved compilerOptions of a tsconfig, or None if they cannot be known here."""
    config, tsc = table(load(path)), package.installed(".bin/tsc")
    if config.get("references"):
        return None
    if tsc:
        try:
            return table(json.loads(run([tsc, "--showConfig", "-p", path], package.path) or "")
                         .get("compilerOptions"))
        except ValueError:
            pass
    return None if config.get("extends") else table(config.get("compilerOptions"))


def check_target(package):
    """Only for packages whose own scripts let tsc emit; bundlers ignore `target` for Node."""
    engine = table(package.json.get("engines")).get("node") or \
        table(root_package.json.get("engines")).get("node") or ""
    starts = [re.match(r"\s*[\^~>=v]*\s*(\d+)", part) for part in str(engine).split("||")]
    if not all(starts):
        return
    node = min(int(m[1]) for m in starts)
    limit = next((year for major, year in NODE_TARGET if node >= major), 2019)
    for words in [c for s in package.scripts.values() for c in commands(s) if c[0] == "tsc"]:
        if {"--noEmit", "--emitDeclarationOnly", "--showConfig"} & set(words):
            continue
        for path in tsc_projects(package, words):
            options = {"target": option(words, "-t", "--target")}
            if not options["target"]:
                options = compiler_options(package, path)
            if options is None:
                note(rel(path), "target against engines.node (needs an installed tsc to resolve "
                     "`extends`, and does not follow `references`)")
                continue
            target = str(options.get("target", "")).lower()
            if options.get("noEmit") or options.get("emitDeclarationOnly") or not target:
                continue
            year = {"es5": 2009, "es6": 2015}.get(target) or \
                (int(target[2:]) if re.match(r"es20\d\d$", target) else None)
            if node < 24 if target == "esnext" else (year or 0) > limit:
                find("medium", rel(path),
                     f'target {options["target"]} with engines.node "{engine}"',
                     f"tsc emits syntax and allows built-ins that Node {node} may not have.",
                     f"Use ES{limit}, or raise engines.node.")


def check_publishable(package):
    data = package.json
    if data.get("private") is True or not (data.get("name") and data.get("version")):
        return
    missing = [f for f in ("description", "license", "repository") if not data.get(f)]
    if missing:
        find("medium", package.file("package.json"),
             "not marked private, and without " + ", ".join(missing),
             "`npm publish` would accept it, with incomplete metadata.",
             'Set `"private": true`, or add the fields if it is meant to be published.')


def is_module(path, package):
    """Whether Node loads this .js file as an ES module: the nearest package.json decides."""
    folder = os.path.dirname(path)
    while folder != package.path and folder.startswith(package.path + os.sep):
        if os.path.isfile(os.path.join(folder, "package.json")):
            return table(load(os.path.join(folder, "package.json"))).get("type") == "module"
        folder = os.path.dirname(folder)
    return package.json.get("type") == "module"


def check_module_type(package):
    bins = package.json.get("bin")
    paths = {bins} if isinstance(bins, str) else set(table(bins).values())
    for script in package.scripts.values():
        paths |= {w for c in commands(script) if c[0] == "node" for w in c[1:]}
    for name in sorted(p for p in paths if isinstance(p, str) and p.endswith(".js")):
        path = os.path.normpath(os.path.join(package.path, name))
        if not os.path.isfile(path) or not is_module(path, package):
            continue
        text = text_of(path)
        common = re.search(r"^\s*(module\.exports\b|exports\.\w+ *=|"
                           r"(const|let|var)\b.*=\s*require\()", text, re.M)
        if common and not re.search(r"^\s*(import|export)\b|createRequire", text, re.M):
            find("high", rel(path), common[0].strip() + ' in a package with "type": "module"',
                 "Node loads .js here as an ES module, where require and module do not exist.",
                 "Rename the file to .cjs, or convert it to import/export.")


def git_ignores(path):
    """True or False, or None if git cannot tell."""
    try:
        code = subprocess.run(["git", "check-ignore", "-q", path], cwd=os.path.dirname(path),
                              capture_output=True, check=False).returncode
    except OSError:
        return None
    return {0: True, 1: False}.get(code)


def check_npmrc(package):
    path = os.path.join(package.path, ".npmrc")
    if not os.path.isfile(path):
        return
    for number, line in enumerate(text_of(path).splitlines(), 1):
        key, _, value = line.strip().partition("=")
        key, value = key.strip(), value.strip().strip("'\"")
        secret = key.split(":")[-1] in ("_authToken", "_auth", "_password", "key")
        in_url = re.search(r"://[^/@\s:]+:[^/@\s]+@", value)
        if line.strip()[:1] in ("#", ";", "") or not (secret or in_url) or not value \
                or "${" in value or value.startswith("$"):
            continue
        ignored = git_ignores(path)
        find("medium" if ignored else "critical", f"{rel(path)}:{number}",
             f"{key} holds a literal credential (value not shown)",
             {True: "The file is ignored by git, so it is exposed on this machine only.",
              False: "The file is not ignored by git, so the credential is or will be in the "
                     "history.",
              None: "Anyone who gets the file can use it. Whether git ignores it is unknown "
                    "(no git, or no repository)."}[ignored],
             "Use an environment variable such as ${NPM_TOKEN}" +
             ("." if ignored else ", and revoke the credential if it was ever committed."))


def check_lockfiles():
    present = {f: LOCKFILES[f] for f in root_package.files if f in LOCKFILES}
    declared = str(root_package.json.get("packageManager") or "").split("@")[0]
    names = ", ".join(present)
    if len(set(present.values())) > 1:
        find("medium", names, "lockfiles of several package managers",
             "Which versions get installed depends on the tool a developer uses.",
             "Keep the lockfile of " + (declared if declared in present.values() else
                                        "the one you use") + ", delete the others.")
    elif declared and present and declared not in present.values():
        find("medium", "package.json", f'packageManager "{root_package.json["packageManager"]}" '
             f"with {names}", "The declared package manager does not read this lockfile.",
             "Align the field and the lockfile.")


def check_drift(packages):
    pinned = {}
    for source in (root_package.json, table(root_package.json.get("pnpm")), WORKSPACE_YAML):
        pinned.update({**table(source.get("overrides")), **table(source.get("resolutions"))})
    seen = {}
    for package in packages:
        for field in DEP_FIELDS[:3]:
            for name, spec in table(package.json.get(field)).items():
                match = re.match(r"[\^~=v]*(\d+)(?:\.(\d+))?", str(spec))
                if match and name not in pinned:
                    line = match[1] if match[1] != "0" else f"0.{match[2]}"
                    seen.setdefault(name, {}).setdefault((line, spec), []).append(
                        package.file("package.json"))
    close = []
    for name, specs in sorted(seen.items()):
        if len({line for line, _ in specs}) > 1:
            single = name in SINGLETONS
            found = "; ".join(f"{v} in {short(files, 3)}" for (_, v), files in specs.items())
            find("high" if single else "medium", "workspace", f"{name}: {found}",
                 "Two copies get installed; this library can break when both are loaded."
                 if single else "Two incompatible versions get installed.",
                 "Align the ranges, for example with a catalog, unless the split is intended.")
        elif len(specs) > 1:
            close.append(f"{name} ({', '.join(spec for _, spec in specs)})")
    if close:
        find("low", "workspace", "different but compatible ranges: " + short(close, 8),
             "Probably drift; they can still resolve to one version.", "Align the ranges.")


ROOT = START = os.path.realpath(sys.argv[1] if len(sys.argv) > 1 else ".")
if not os.path.isfile(os.path.join(START, "package.json")):
    sys.exit(f"No package.json in {START}: config-doctor checks JavaScript projects.")
ROOT = workspace_root(START)
findings.clear()
WORKSPACE_YAML = table(load(os.path.join(ROOT, "pnpm-workspace.yaml")))
root_package = Package(ROOT)
patterns = workspace_globs(ROOT)
folders = members(ROOT, patterns) if patterns else []
if patterns and not [f for f in folders if f != ROOT] and "." not in patterns:
    find("high", "package.json / pnpm-workspace.yaml", "workspaces: " + ", ".join(patterns),
         "No folder with a package.json matches, so there is no workspace.",
         "Correct the patterns.")
workspace = [root_package] + [Package(f) for f in folders if f != ROOT]
audited = workspace if START == ROOT else [p for p in workspace if p.path == START]

for pkg in audited:
    for config in pkg.files:
        if config in STRICT_JSON | YAML or JSONC.match(config):
            load(os.path.join(pkg.path, config))
    check_scripts(pkg)
    check_eslintrc(pkg)
    check_with_tools(pkg)
    check_target(pkg)
    check_publishable(pkg)
    check_module_type(pkg)
    check_npmrc(pkg)
if root_package not in audited:
    check_npmrc(root_package)
check_lockfiles()
check_typescript(audited)
if len(workspace) > 1:
    check_drift(workspace)

print(f"PROJECT {ROOT}")
print(f"PACKAGES {len(audited)}: " + short((rel(p.path) for p in audited), 12))
for pkg in audited:
    for config in pkg.files + ["src/middleware.ts", "src/middleware.js"]:
        match = READ_CONFIGS.match(config)
        if match and os.path.isfile(os.path.join(pkg.path, config)):
            owner = {"postcss": "tailwindcss", "tailwind": "tailwindcss"}.get(match[1], match[1])
            owner = "next" if match[2] else owner
            version = pkg.major(owner)
            if version is not None or pkg.provides((owner,)):
                print(f"READ {pkg.file(config)} ({owner} {version or 'version unknown'})")
        elif re.match(r"(eslint|nuxt|svelte)\.config\.\w+$|vercel\.[cm]?[jt]s$", config):
            note(pkg.file(config), "contents of code configs without a rule here")
order = ("critical", "high", "medium", "low")
groups = {}
for level, where, *detail in findings:
    files = groups.setdefault((level, *detail), [])
    if where not in files:
        files.append(where)
for level, what, reason, remedy in sorted(groups, key=lambda group: order.index(group[0])):
    files = groups[level, what, reason, remedy]
    print(f"\nFINDING {level} | {short(files)}\n  found: {what}\n  why: {reason}\n  fix: {remedy}")
print(f"\nTOTAL {len(groups)}: " + ", ".join(
    f"{sum(g[0] == level for g in groups)} {level}" for level in order))
for reason, places in notes.items():
    print(f"NOT CHECKED {reason}: {short(places)}")
