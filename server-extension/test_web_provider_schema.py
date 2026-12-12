import re
import unittest
from pathlib import Path
from web_provider_schema import include_tavily, constraint_statements, SEARCH, FETCH

HERE = Path(__file__).resolve().parent
BASE = '''before
ALTER TABLE "WebSearchSettings" DROP CONSTRAINT IF EXISTS "WebSearchSettings_valid";
ALTER TABLE "WebFetchSettings" DROP CONSTRAINT IF EXISTS "WebFetchSettings_valid";
ALTER TABLE "WebToolProvider" DROP CONSTRAINT IF EXISTS "WebToolProvider_valid";
ALTER TABLE "WebSearchSettings" ADD CONSTRAINT "WebSearchSettings_valid" CHECK (
  "id" = 'global' AND ("provider" IS NULL OR "provider" IN (SEARCH)));
ALTER TABLE "WebFetchSettings" ADD CONSTRAINT "WebFetchSettings_valid" CHECK (
  "id" = 'global' AND ("provider" IS NULL OR "provider" IN (FETCH)));
ALTER TABLE "WebToolProvider" ADD CONSTRAINT "WebToolProvider_valid" CHECK (
  (("tool" = 'search' AND "provider" IN (SEARCH)) OR ("tool" = 'fetch' AND "provider" IN (FETCH))) AND
  ("secret" IS NULL OR length(btrim("secret")) > 0) AND
  ("checkStatus" IS NULL OR "checkStatus" IN ('passed', 'failed')) AND
  (("checkStatus" IS NULL) = ("checkedAt" IS NULL)));
-- Preserve deletion markers
after'''.replace('SEARCH', SEARCH).replace('FETCH', FETCH)


class WebProviderSchemaTests(unittest.TestCase):
    def test_catalog_matches_database_lists(self):
        catalog = (HERE / '../vendor/packages/contracts/src/web-search.ts').resolve().read_text()
        patched = include_tavily(BASE)
        for name, providers in [('SEARCH_PROVIDER_LIST', SEARCH), ('FETCH_PROVIDER_LIST', FETCH)]:
            section = catalog.split('export const ' + name + ' = [', 1)[1].split('] as const', 1)[0]
            allowed = set(re.findall(r'id: "([^"]+)"', section))
            self.assertEqual(allowed, set(re.findall(r"'([^']+)'", "'tavily', " + providers)))
        self.assertEqual(patched.count("'tavily'"), 4)

    def test_preserves_other_constraints(self):
        patched = include_tavily(BASE)
        self.assertIn('length(btrim("secret")) > 0', patched)
        self.assertIn('(("checkStatus" IS NULL) = ("checkedAt" IS NULL))', patched)
        self.assertTrue(patched.startswith('before\n'))
        self.assertTrue(patched.endswith('\nafter'))

    def test_idempotent(self):
        self.assertEqual(include_tavily(BASE), include_tavily(include_tavily(BASE)))

    def test_rejects_unexpected_catalog(self):
        with self.assertRaises(ValueError):
            include_tavily(BASE.replace("'perplexity'", "'new-provider'", 1))

    def test_only_six_constraint_statements_are_applied(self):
        statements = constraint_statements(BASE)
        self.assertEqual(len(statements), 6)
        self.assertTrue(all(x.startswith('ALTER TABLE "Web') for x in statements))


if __name__ == '__main__':
    unittest.main()
