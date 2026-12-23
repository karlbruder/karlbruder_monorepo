"""Guard migration dates and the generated revision workflow."""

import ast
from datetime import date, datetime, timezone
from pathlib import Path
import re
import shutil

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory


BACKEND_DIR = Path(__file__).resolve().parents[1]
# These existing revisions predate generated creation timestamps.
LEGACY_UNDATED_FILES = {
    "20261103_0001_initial_domain_schema.py",
    "20261114_0001_add_karlmart_schemas.py",
    "20261114_0002_add_tournament_tags.py",
    "20261117_0001_add_tournament_documents.py",
    "20261117_0002_record_policy_versions_and_drop_legacy_fields.py",
    "20261201_0001_capacity_classification.py",
    "20261202_0001_multiple_order_payments.py",
    "20261204_0001_document_current.py",
    "20261204_0002_tournament_messaging.py",
    "20261206_0001_message_files.py",
}


def test_migration_filename_dates_match_recorded_creation_dates():
    """DATA-005: New migration names retain Alembic's recorded creation day."""

    for path in sorted((BACKEND_DIR / "alembic" / "versions").glob("*.py")):
        if path.name == "__init__.py":
            continue
        filename_date = datetime.strptime(path.name.split("_", 1)[0], "%Y%m%d").date()
        docstring = ast.get_docstring(ast.parse(path.read_text())) or ""
        created = re.search(r"^Create Date: (.+)$", docstring, re.MULTILINE)
        if path.name in LEGACY_UNDATED_FILES and created is None:
            continue
        assert created is not None, f"{path.name}: missing generated Create Date"
        created_at = datetime.fromisoformat(created.group(1))
        assert created_at.utcoffset() == timezone.utc.utcoffset(None), (
            f"{path.name}: Create Date must include the UTC offset"
        )
        assert filename_date == created_at.date(), (
            f"{path.name}: filename date differs from Create Date {created_at}"
        )
        time_segment = path.name.split("_")[1]
        if len(time_segment) == 6 and time_segment.isdigit():
            assert time_segment == created_at.strftime("%H%M%S"), (
                f"{path.name}: filename time differs from Create Date {created_at}"
            )


def test_migration_chain_has_one_head_and_dates_do_not_go_backwards():
    """DATA-005: A child migration cannot be dated before its parent."""

    scripts = ScriptDirectory.from_config(Config(str(BACKEND_DIR / "alembic.ini")))
    assert len(scripts.get_heads()) == 1
    for revision in scripts.walk_revisions():
        child_date = date.fromisoformat(Path(revision.path).name[:8])
        parents = revision.down_revision
        if parents is None:
            continue
        for parent_id in (parents,) if isinstance(parents, str) else parents:
            parent = scripts.get_revision(parent_id)
            parent_date = date.fromisoformat(Path(parent.path).name[:8])
            assert child_date >= parent_date, (
                f"{revision.revision} is dated before parent {parent_id}"
            )


def test_alembic_generates_current_utc_dates_and_unique_revision_ids(tmp_path):
    """The real config and template generate matching dates without manual IDs."""

    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(tmp_path))
    (tmp_path / "versions").mkdir()
    shutil.copyfile(BACKEND_DIR / "alembic" / "script.py.mako", tmp_path / "script.py.mako")

    before = datetime.now(timezone.utc).date()
    first = command.revision(config, message="first generated change")
    second = command.revision(config, message="second generated change")
    after = datetime.now(timezone.utc).date()

    assert first.revision != second.revision
    assert second.down_revision == first.revision
    for revision in (first, second):
        path = Path(revision.path)
        docstring = ast.get_docstring(ast.parse(path.read_text()))
        created = re.search(r"^Create Date: (.+)$", docstring, re.MULTILINE)
        assert created is not None
        created_at = datetime.fromisoformat(created.group(1))
        assert created_at.utcoffset() == timezone.utc.utcoffset(None)
        assert before <= created_at.date() <= after
        assert path.name.startswith(f"{created_at:%Y%m%d_%H%M%S}_{revision.revision}_")


@pytest.mark.parametrize(
    ("first_time", "second_time"),
    [
        ("2026-12-23T09:11:05+00:00", "2026-12-23T09:11:06+00:00"),
        ("2026-12-23T09:59:59+00:00", "2026-12-23T10:00:00+00:00"),
        ("2026-12-23T23:59:59+00:00", "2026-12-24T00:00:00+00:00"),
    ],
)
def test_generated_filenames_sort_by_utc_creation_time(
    tmp_path, monkeypatch, first_time, second_time
):
    """DATA-AC-007: Timestamp prefixes sort by generation time to the second."""

    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(tmp_path))
    (tmp_path / "versions").mkdir()
    shutil.copyfile(BACKEND_DIR / "alembic" / "script.py.mako", tmp_path / "script.py.mako")
    created_dates = iter(datetime.fromisoformat(value) for value in (first_time, second_time))
    monkeypatch.setattr(ScriptDirectory, "_generate_create_date", lambda self: next(created_dates))

    # Descending IDs ensure the timestamp, rather than the random ID, sets the order.
    first = command.revision(config, message="first change", rev_id="ffffffffffff")
    second = command.revision(config, message="second change", rev_id="000000000001")

    assert second.down_revision == first.revision
    for revision, created_time in ((first, first_time), (second, second_time)):
        expected_prefix = datetime.fromisoformat(created_time).strftime("%Y%m%d_%H%M%S")
        assert Path(revision.path).name.startswith(f"{expected_prefix}_{revision.revision}_")
    assert Path(first.path).name < Path(second.path).name
