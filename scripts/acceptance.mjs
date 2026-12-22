// Validate the source JSON and generate traceable acceptance criteria for both plan views.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const [mode, arg] = process.argv.slice(2);
assert(['--check', '--show', '--write'].includes(mode), 'Use --check, --write or --show TASK-ID');
const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
const planFile = 'docs/jerry-roadmap.md';
const boardFile = 'docs/jerry-roadmap.html';
const plan = read(planFile);
const board = read(boardFile);
const entries = [...plan.matchAll(/^- \[[ xX]\] \*\*([A-Z]\d{2}) · (.+?)\*\*/gm)].map(([, id, title]) => [id, title]);
const tasks = new Map(entries);
assert.equal(tasks.size, entries.length, 'Duplicate roadmap task');
const rows = JSON.parse(board.match(/^const rows=(.+);$/m)[1]);
assert.deepEqual(rows.map(r => [r.id, r.t]), entries, 'HTML and Markdown task IDs and titles differ');
const groups = Object.fromEntries(entries.map(([id]) => [id, []]));
const all = new Map();
const titles = new Set();
const types = {unit:'Đơn vị', integration:'Tích hợp', e2e:'Đầu cuối', manual:'Thủ công', performance:'Hiệu năng'};
const valid = v => typeof v === 'string' && v.trim().length > 0 && !/[\r\n\uFFFD]/.test(v);
const files = readdirSync('tests/acceptance');
for (const file of files.filter(f => f.endsWith('.json'))) {
  const items = JSON.parse(read('tests/acceptance/' + file));
  assert(Array.isArray(items) && items.length, file);
  for (const t of items) {
    const id = t.id;
    assert(/^[A-Z]\d{2}-(?!00)\d{2}$/.test(id) && !all.has(id), 'Invalid or duplicate ID ' + id);
    const parent = id.slice(0, 3);
    assert(tasks.has(parent), 'No roadmap task for ' + id);
    assert(['P0','P1','P2'].includes(t.priority) && Object.hasOwn(types,t.type), id);
    assert(valid(t.title) && valid(t.pre) && !titles.has(t.title), 'Missing or duplicate title or setup ' + id);
    for (const a of [t.steps, t.expected, t.tags]) assert(Array.isArray(a) && a.length && a.every(valid), id);
    assert(t.steps.length >= 2 && t.steps.length === t.expected.length, 'Unpaired step or result ' + id);
    all.set(id, t);
    titles.add(t.title);
    groups[parent].push(t);
  }
}
for (const [id, cases] of Object.entries(groups)) {
  assert(cases.length, 'No acceptance tests for ' + id);
  cases.sort((a,b) => a.id.localeCompare(b.id));
}
for (let i = 1; i <= 12; i++) {
  const tag = 'lesson-' + String(i).padStart(2,'0');
  assert(groups[i <= 6 ? 'C05' : 'C06'].some(t => t.tags.includes(tag)), 'Missing Academy ' + tag);
}
const automated = new Map();
for (const file of files.filter(f => f.endsWith('.test.ts'))) {
  for (const [id] of read('tests/acceptance/' + file).matchAll(/\b[A-Z]\d\d-\d\d\b/g)) {
    assert(all.has(id), 'Unknown test reference in ' + file + ' ' + id);
    automated.set(id, file);
  }
}
function render(t) {
  const code = automated.get(t.id);
  const link = code ? ' · [Kiểm tra tự động liên quan](../tests/acceptance/' + code + ')' : '';
  return [
    '<a id="tc-' + t.id + '"></a>',
    '### ' + t.id + ' · ' + t.title,
    '', '**' + t.priority + '** · ' + types[t.type] + link,
    '', '**Chuẩn bị** — ' + t.pre, '',
    ...t.steps.map((step,i) => (i+1) + '. ' + step + '\n   - **Cần đạt** — ' + t.expected[i]),
    '',
  ].join('\n');
}
if (mode === '--show') {
  const id = arg?.toUpperCase();
  const cases = all.has(id) ? [all.get(id)] : groups[id];
  assert(Array.isArray(cases), 'Use npm run plan:case -- E01 or E01-02');
  console.log(cases.map(render).join('\n'));
  process.exit(0);
}

const book = [
  '# Jerry Badminton · Chuẩn nghiệm thu theo chức năng', '',
  '[Kế hoạch](./jerry-roadmap.md) · [Bảng tương tác](./jerry-roadmap.html) · [Nguồn và cách chạy](../tests/acceptance/README.md)', '',
  '**' + all.size + ' ca cho ' + tasks.size + ' đầu việc.** Đây là kết quả mong đợi. Loại kiểm thử chỉ cách kiểm tra phù hợp. Liên kết Vitest chỉ ra phần có kiểm tra tự động, chưa xác nhận giao diện hay thiết bị thật.', '',
  'P0 kiểm tra hành vi cốt lõi, P1 kiểm tra hồi quy và tình huống bổ sung, P2 kiểm tra ưu tiên thấp hơn. Nếu còn một cấu hình chưa kiểm chứng thì ca đó chưa đạt đầy đủ.', '',
  'Tệp sinh từ JSON bằng npm run plan:sync. Sửa dữ liệu nguồn để giữ thay đổi.', '',
  '| Công việc | Số ca | P0 | P1 | P2 |', '|---|---:|---:|---:|---:|',
  ...entries.map(([id, title]) => {
    const a = groups[id];
    return '| [' + id + ' · ' + title + '](#task-' + id + ') | ' + a.length + ' | ' +
      ['P0','P1','P2'].map(p => a.filter(t => t.priority === p).length).join(' | ') + ' |';
  }), '',
  ...entries.flatMap(([id, title]) => [
    '<a id="task-' + id + '"></a>', '## ' + id + ' · ' + title, '', ...groups[id].map(render),
  ]),
].join('\n');
let current;
const linked = new Set();
const nextPlan = plan.split('\n').filter(line => !line.startsWith('  - **Ca chuẩn** — ')).map(line => {
  const match = line.match(/^- \[[ xX]\] \*\*([A-Z]\d{2}) · /);
  if (match) current = match[1];
  if (!line.startsWith('  - **Nghiệm thu** — ')) return line;
  assert(current && !linked.has(current), 'Invalid acceptance block ' + current);
  linked.add(current);
  const links = groups[current].map(t => '[' + t.id + '](./jerry-testcases.md#tc-' + t.id + ')');
  return line + '\n  - **Ca chuẩn** — ' + links.join(' · ');
}).join('\n');
assert.equal(linked.size, tasks.size, 'Every task needs a Nghiệm thu block');
const pattern = /^const casesByTask=.+;$/m;
assert(pattern.test(board), 'Missing embedded case data');
const nextBoard = board.replace(pattern, () => 'const casesByTask=' + JSON.stringify(groups).replaceAll('<','\\u003c') + ';');
for (const [file, output] of [['docs/jerry-testcases.md',book],[planFile,nextPlan],[boardFile,nextBoard]]) {
  if (existsSync(file) && read(file) === output) continue;
  assert(mode === '--write', file + ' is missing or stale. Run npm run plan:sync and review changes.');
  writeFileSync(file, output);
}
console.log(all.size + ' cases, ' + tasks.size + ' tasks, ' + automated.size + ' IDs referenced in Vitest.');
