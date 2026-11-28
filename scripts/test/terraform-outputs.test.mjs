import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const lib = join(root, 'scripts/lib/terraform-outputs.sh');

const bash = (source, env = {}) =>
  spawnSync('/bin/bash', ['-c', `set -euo pipefail\nsource "$LIB"\n${source}`], {
    encoding: 'utf8',
    env: { ...process.env, LIB: lib, ...env },
  });

const outputs = {
  text: 'He said "olá" — with  spaces',
  enabled: true,
  count: 42,
  ratio: 1.5,
  hosts: ['a.example.com', 'b.example.com'],
  provider: { name: 'Corp', claims: { email: 'email' } },
  multiline: 'first line\nsecond line',
  empty: '',
  nothing: null,
};
const json = JSON.stringify(
  Object.fromEntries(
    Object.entries(outputs).map(([name, value]) => [name, { sensitive: false, value }]),
  ),
);

// The raw column mirrors `terraform output -raw NAME`; json mirrors
// `terraform output -json NAME`. null means the lookup fails.
const cases = [
  ['text', outputs.text, JSON.stringify(outputs.text)],
  ['enabled', 'true', 'true'],
  ['count', '42', '42'],
  ['ratio', '1.5', '1.5'],
  ['hosts', null, JSON.stringify(outputs.hosts)],
  ['provider', null, JSON.stringify(outputs.provider)],
  ['multiline', outputs.multiline, JSON.stringify(outputs.multiline)],
  ['empty', '', '""'],
  ['nothing', null, 'null'],
  ['missing', null, null],
];

for (const [name, raw, asJson] of cases) {
  for (const [mode, expected] of [
    ['raw', raw],
    ['json', asJson],
  ]) {
    test(`tf_output_value ${mode} ${name}`, () => {
      const result = bash(`TF_OUTPUTS_JSON="$OUTPUTS"\ntf_output_value "$NAME" "$MODE"`, {
        OUTPUTS: json,
        NAME: name,
        MODE: mode,
      });
      if (expected === null) {
        assert.equal(result.status, 1, result.stdout);
        assert.equal(result.stdout, '');
      } else {
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stdout, expected);
      }
    });
  }
}

const fakeTerraform = (t, script) => {
  const directory = mkdtempSync(join(tmpdir(), 'aidlc-tf-outputs-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'terraform'), `#!/bin/bash\n${script}\n`, { mode: 0o755 });
  return bin;
};

test('tf_outputs_load reads every output with one call and passes global options', (t) => {
  const bin = fakeTerraform(
    t,
    `printf '%s\\n' "$*" >&2\n[[ "$*" == "-chdir=/state output -json" ]] || exit 9\nprintf '%s' "$OUTPUTS"`,
  );
  const result = bash('tf_outputs_load -chdir=/state\ntf_output_value text', {
    PATH: `${bin}:${process.env.PATH}`,
    OUTPUTS: json,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, outputs.text);
});

test('tf_outputs_load keeps only the first stderr line of a failed call', (t) => {
  const bin = fakeTerraform(
    t,
    `printf '\\n  \\nError: Backend initialization required\\nRun terraform init\\n' >&2\nexit 1`,
  );
  const result = bash(
    'tf_outputs_load\nprintf "<%s>" "$TF_OUTPUTS_JSON" "$TF_OUTPUTS_ERROR"\ntf_outputs_error_hint\ntf_output_value text || echo missing',
    { PATH: `${bin}:${process.env.PATH}` },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '<{}><Error: Backend initialization required>missing\n');
  assert.equal(result.stderr, '  terraform output: Error: Backend initialization required\n');
});

test('tf_outputs_load stops with a clear error when node is missing', (t) => {
  const bin = fakeTerraform(t, `printf '{}'`);
  const result = bash('tf_outputs_load\necho loaded', { PATH: bin });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /node is required to read the Terraform outputs/);
});
