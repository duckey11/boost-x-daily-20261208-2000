// Entry program for the make.fun boost-x daily bounty (Node 22, standard library only).
// It reads POSTS.json from the bot directory, checks the list holds exactly four quote
// posts by @zmita_ta, each with its own address, and writes a validation report to the
// output directory. The posts themselves are the entry: the house reads POSTS.json from
// the repository and each post's reposts, quotes and likes from X. Nothing written here
// is scored; the report only proves the list was checked before it was handed in.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for
// /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '.';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? 'out';

// The make.fun pool post each of our quote posts answers, in the same order as
// POSTS.json: author, pool post id, and the pool post's address on X.
const QUOTED_POOL = [
  { author: 'Dan Kulkov', pool_handle: 'Wow Keywords', pool_id: '2130201577667584226' },
  { author: 'Daniel Pope', pool_handle: 'Marketing Vault', pool_id: '2130159120573501688' },
  { author: 'Paulius Masalskas', pool_handle: 'Creator Hunter', pool_id: '2130102330930467037' },
  { author: 'Gil Hildebrand', pool_handle: 'Subscribr', pool_id: '2130054905956106570' },
];

const POST_URL = /^https:\/\/x\.com\/zmita_ta\/status\/(\d+)$/;
const EXPECTED_COUNT = 4;

// The output folder is made readable from the moment it exists, before any file
// is written into it, and every file written into it is world-readable.
mkdirSync(OUTPUT_DIR, { recursive: true, mode: 0o755 });
chmodSync(OUTPUT_DIR, 0o755);

const errors = [];
let posts = [];

try {
  const raw = readFileSync(join(BOT_DIR, 'POSTS.json'), 'utf8');
  const data = JSON.parse(raw);
  if (!data || !Array.isArray(data.posts)) {
    errors.push('POSTS.json does not hold a "posts" array');
  } else {
    posts = data.posts;
  }
} catch (err) {
  errors.push(`POSTS.json could not be read: ${(err as Error).message}`);
}

if (posts.length !== EXPECTED_COUNT) {
  errors.push(`expected exactly ${EXPECTED_COUNT} posts, found ${posts.length}`);
}

const seen = new Set();
const validated = posts.map((url, index) => {
  const match = typeof url === 'string' ? POST_URL.exec(url) : null;
  const id = match ? match[1] : null;
  if (typeof url !== 'string' || !match) {
    errors.push(`post ${index + 1} is not a https://x.com/zmita_ta/status/<digits> address: ${String(url)}`);
  } else if (seen.has(url)) {
    errors.push(`post ${index + 1} repeats an earlier address: ${url}`);
  } else {
    seen.add(url);
  }
  const pool = QUOTED_POOL[index] ?? null;
  return {
    url: typeof url === 'string' ? url : String(url),
    id,
    valid: Boolean(match),
    quoted_pool_post: pool
      ? {
          author: pool.author,
          pool_handle: pool.pool_handle,
          pool_id: pool.pool_id,
          url: `https://x.com/makefunai/status/${pool.pool_id}`,
        }
      : null,
  };
});

// A repeated address is only valid at its first mention.
validated.forEach((entry, index) => {
  const first = posts.indexOf(entry.url);
  entry.valid = Boolean(entry.id) && first === index;
});

const report = {
  format: 'makefun/x-posts-validated/v1',
  competition: 'boost-x-daily-20261208-2000',
  account: 'zmita_ta',
  posts: validated,
  validation: {
    expected_count: EXPECTED_COUNT,
    found_count: posts.length,
    unique_count: seen.size,
    all_valid: errors.length === 0,
    errors,
  },
};

const reportText = `${JSON.stringify(report, null, 2)}\n`;
writeFileSync(join(OUTPUT_DIR, 'validated-posts.json'), reportText, { mode: 0o644 });
chmodSync(join(OUTPUT_DIR, 'validated-posts.json'), 0o644);
try {
  copyFileSync(join(BOT_DIR, 'POSTS.json'), join(OUTPUT_DIR, 'POSTS.json'));
  chmodSync(join(OUTPUT_DIR, 'POSTS.json'), 0o644);
} catch (err) {
  errors.push(`POSTS.json could not be copied to the output directory: ${(err as Error).message}`);
  writeFileSync(join(OUTPUT_DIR, 'validated-posts.json'), `${JSON.stringify({ ...report, validation: { ...report.validation, all_valid: false, errors } }, null, 2)}\n`, { mode: 0o644 });
  chmodSync(join(OUTPUT_DIR, 'validated-posts.json'), 0o644);
}

if (errors.length > 0) {
  for (const message of errors) console.error(message);
  process.exit(1);
}

console.log(`validated ${posts.length} posts, all valid`);
