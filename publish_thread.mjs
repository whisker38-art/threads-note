#!/usr/bin/env node
/**
 * 본글(이미지 images/<숫자>/) + 이어지는 답글을 한 번에 발행한다. 작업 스케줄러 진입점.
 *   node publish_thread.mjs posts/64_특가_햅쌀.txt posts/64_특가_햅쌀_2.txt [--dry]
 * 같은 원고가 logs/schedule.log 에 OK 로 남아 있으면 아무것도 하지 않는다(중복 방지).
 */
import { readFileSync, existsSync, readdirSync, appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publish } from './threads_publish.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const REPO = 'whisker38-art/threads-note', BRANCH = 'main';
const LOG = join(ROOT, 'logs', 'schedule.log');
const [mainRel, replyRel] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dry = process.argv.includes('--dry');

for (const line of (existsSync(join(ROOT, '.env')) ? readFileSync(join(ROOT, '.env'), 'utf8') : '').replace(/^﻿/, '').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && m[2].trim()) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
const note = (s) => { mkdirSync(join(ROOT, 'logs'), { recursive: true }); appendFileSync(LOG, `${new Date().toISOString()}\t${s}\n`, 'utf8'); };
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/^﻿/, '').replace(/\r/g, '').trim();
const done = (rel) => existsSync(LOG) && readFileSync(LOG, 'utf8').split('\n').some((l) => l.includes(`\tOK ${rel} `));
const images = (rel) => {
  const num = basename(rel).match(/^(\d+)/)?.[1]; const dir = join(ROOT, 'images', num || '_');
  return existsSync(dir) ? readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()
    .map((f) => `https://raw.githubusercontent.com/${REPO}/${BRANCH}/images/${num}/${f}`) : [];
};

const token = process.env.THREADS_ACCESS_TOKEN, userId = process.env.THREADS_USER_ID;
try {
  if (done(mainRel)) { console.log('이미 발행됨, 건너뜀:', mainRel); process.exit(0); }
  const t1 = read(mainRel), t2 = replyRel ? read(replyRel) : null;
  for (const [r, t] of [[mainRel, t1], [replyRel, t2]]) if (t && [...t].length > 500) throw new Error(`500자 초과 ${r} (${[...t].length}자)`);
  const imgs = images(mainRel);
  const id = await publish({ token, userId, text: t1, images: imgs, dry });
  if (!dry) note(`OK ${mainRel} id=${id} img=${imgs.length}`);
  if (t2) {
    if (!dry) await new Promise((r) => setTimeout(r, 8000));
    const rid = await publish({ token, userId, text: t2, replyTo: id || 'DRY', dry });
    if (!dry) note(`OK ${replyRel} id=${rid} img=0 reply=${id}`);
  }
} catch (e) { note(`FAIL ${mainRel} ${e?.message ?? e}`); console.error(e); process.exit(1); }
