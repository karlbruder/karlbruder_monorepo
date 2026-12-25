import subprocess
import sys

import pytest


@pytest.mark.parametrize(
    "module_name",
    [
        "app.tournaments.configuration.catalog",
        "app.tournaments.configuration.slugs",
    ],
)
def test_configuration_module_imports_without_a_circular_dependency(module_name):
    subprocess.run(
        [sys.executable, "-c", f"import {module_name}"],
        check=True,
    )
