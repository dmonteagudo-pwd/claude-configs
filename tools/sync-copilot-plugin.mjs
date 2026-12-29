#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const plugin = 'profile-al-development';
const mode = process.argv[2];
const staged = mode === '--staged';
const check = mode === '--check';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const normalized = (text) => text.replace(/\r\n/g, '\n');
const read = (file) => normalized(staged ? git('show', `:${file}`) : readFileSync(resolve(root, file), 'utf8'));

function sync(file, contents) {
  const target = resolve(root, file);
  const current = existsSync(target) ? normalized(readFileSync(target, 'utf8')) : null;
  if (staged) {
    const indexed = git('ls-files', '--', file) ? read(file) : null;
    if (indexed === contents) return;
    if (current !== indexed && current !== contents) {
      throw new Error(`${file} has unstaged changes; refusing to overwrite it.`);
    }
  } else {
    if (current === contents) return;
    if (check) throw new Error(`${file} is out of sync. Run node tools/sync-copilot-plugin.mjs.`);
  }
  if (current !== contents) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents, 'utf8');
  }
  if (staged) git('add', '--', file);
}

const manifest = JSON.parse(read(`${plugin}/.claude-plugin/plugin.json`));
const agents = manifest.agents.map((file) => {
  const name = /^\.\/agents\/([\w-]+\.md)$/.exec(file)?.[1];
  if (!name) throw new Error(`Unexpected Claude agent path: ${file}`);
  const source = read(`${plugin}/agents/${name}`);
  const frontmatter = /^---\n([\s\S]*?)\n---(?=\n|$)/.exec(source);
  if (!frontmatter) throw new Error(`Missing frontmatter in ${file}`);
  const target = `./copilot-agents/${name}`;
  const metadata = frontmatter[1].split('\n').filter((line) => !line.startsWith('model:')).join('\n');
  sync(`${plugin}/${target.slice(2)}`, `---\n${metadata}\n---${source.slice(frontmatter[0].length)}`);
  return target;
});

sync(`${plugin}/plugin.json`, `${JSON.stringify({ ...manifest, agents }, null, 2)}\n`);
