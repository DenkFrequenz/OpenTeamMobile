"""Keep the database allowlists aligned with the extended web provider catalog."""
SEARCH = "'exa', 'brave', 'parallel', 'firecrawl', 'bing-serpapi', 'perplexity'"
FETCH = "'builtin', 'exa', 'parallel', 'firecrawl'"


def include_tavily(source):
    start = source.index('ALTER TABLE "WebSearchSettings" DROP CONSTRAINT')
    end = source.index('\n-- Preserve deletion markers', start)
    block = source[start:end]
    for providers in (SEARCH, FETCH):
        updated = "'tavily', " + providers
        if block.count(updated) == 2:
            continue
        if block.count(providers) != 2 or updated in block:
            raise ValueError('Unexpected web provider constraints; review the catalog before applying')
        block = block.replace(providers, updated)
    return source[:start] + block + source[end:]


def constraint_statements(source):
    source = include_tavily(source)
    start = source.index('ALTER TABLE "WebSearchSettings" DROP CONSTRAINT')
    end = source.index('\n-- Preserve deletion markers', start)
    return [statement.strip() for statement in source[start:end].split(';') if statement.strip()]


if __name__ == '__main__':
    import argparse
    from pathlib import Path
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--sql', action='store_true', help='Print the transactional database update without changing files')
    args = parser.parse_args()
    source = args.checkout / 'packages/db/prisma/sql/raw-schema.sql'
    text = source.read_text()
    if args.sql:
        print('BEGIN;\nSET LOCAL lock_timeout = \'3s\';\n' + ';\n'.join(constraint_statements(text)) + ';\nCOMMIT;')
    else:
        source.write_text(include_tavily(text))
        print('Updated web provider constraints in ' + str(source))
