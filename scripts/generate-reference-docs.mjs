// Writes the generated reference pages under docs/reference/.
//   node scripts/generate-reference-docs.mjs          regenerate the pages
//   node scripts/generate-reference-docs.mjs --check  fail when they are stale
import { stalePages, staleMessage, writeReferencePages } from './reference-docs/index.mjs';

if (process.argv.includes('--check')) {
  const stale = stalePages();
  if (stale.length) {
    console.error(staleMessage(stale));
    process.exit(1);
  }
  console.log('Generated reference pages are up to date.');
} else {
  for (const path of writeReferencePages()) console.log(`wrote ${path}`);
}
