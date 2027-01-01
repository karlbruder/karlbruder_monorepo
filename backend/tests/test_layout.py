"""Source and test files follow the layout rules in AGENTS.md."""

from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
APP = BACKEND / "app"
TESTS = BACKEND / "tests"

DOMAINS = ("api", "athletes", "auth", "karlmart", "messaging", "tournaments")
INTEGRATION_PACKAGES = ("auth/supabase",)
# Entry points that sit at a domain root without being one of the layout modules.
ROOT_EXCEPTIONS = {"api/exception_handlers.py", "auth/dependencies.py"}
LAYER_PACKAGES = {"models", "routers", "schemas", "services", "templates"}
ROOT_MODULES = {"__init__.py", "exceptions.py", "models.py", "schemas.py", "services.py"}
ROUTER_MODULES = {"__init__.py", "anonymous.py", "authenticated.py", "staff.py"}
# Tests that guard a whole package or the migrations instead of one module.
UNMIRRORED_TESTS = {"test_layout.py", "test_migrations.py", "tournaments/test_module_imports.py"}


def domain_packages():
    """Domain and subdomain folders, without their layer and integration packages."""
    for domain in DOMAINS:
        for folder in [APP / domain, *(APP / domain).rglob("*")]:
            if not folder.is_dir() or not any(folder.glob("*.py")):
                continue
            relative = folder.relative_to(APP)
            if LAYER_PACKAGES.intersection(relative.parts):
                continue
            if relative.as_posix() not in INTEGRATION_PACKAGES:
                yield folder


def test_domain_roots_hold_only_layout_modules():
    misplaced = [
        module.relative_to(APP).as_posix()
        for folder in domain_packages()
        for module in folder.glob("*.py")
        if module.name not in ROOT_MODULES
        and module.relative_to(APP).as_posix() not in ROOT_EXCEPTIONS
    ]

    assert misplaced == []


def test_domain_router_files_are_named_by_audience():
    misplaced = [
        module.relative_to(APP).as_posix()
        for domain in DOMAINS
        for module in (APP / domain).rglob("*.py")
        if module.name == "router.py"
        or ("routers" in module.relative_to(APP).parts and module.name not in ROUTER_MODULES)
    ]

    assert misplaced == []


def test_routers_live_only_at_the_domain_root():
    misplaced = [
        folder.relative_to(APP).as_posix()
        for folder in APP.rglob("routers")
        if any(folder.rglob("*.py")) and len(folder.relative_to(APP).parts) != 2
    ]

    assert misplaced == []


def source_folder(test: Path) -> Path:
    parts = test.relative_to(TESTS).parent.parts
    if parts[:1] == ("config",):
        return BACKEND.joinpath(*parts)
    return APP.joinpath(*parts)


def test_every_test_file_mirrors_a_source_module():
    unmirrored = []
    for test in TESTS.rglob("test_*.py"):
        if test.relative_to(TESTS).as_posix() in UNMIRRORED_TESTS:
            continue
        folder = source_folder(test)
        modules = [
            path.stem
            for path in (folder.iterdir() if folder.is_dir() else [])
            if path.suffix == ".py" or (path.is_dir() and any(path.glob("*.py")))
        ]
        subject = test.stem.removeprefix("test_")
        if not any(subject == name or subject.startswith(f"{name}_") for name in modules):
            unmirrored.append(test.relative_to(TESTS).as_posix())

    assert unmirrored == []
