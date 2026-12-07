import unittest

from plan import validation_mode


class ValidationModeTest(unittest.TestCase):
    def test_review_only_markdown(self):
        self.assertEqual(validation_mode([b"docs/design/a.md", b"docs/decisions/b.md"]), "docs")

    def test_full_for_executable_docs_mixed_renames_and_unknown_paths(self):
        for paths in (
            [],
            [b"docs/install/with-your-agent.md"],
            [b"docs/design/a.md", b"scripts/ci/check.sh"],
            [b"docs/design/a.md", b"docs/design/new/a.md"],
            [b"docs/design/screenshots.png"],
            [b"new-tool"],
        ):
            with self.subTest(paths=paths):
                self.assertEqual(validation_mode(paths), "full")


if __name__ == "__main__":
    unittest.main()
