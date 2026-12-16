// How the Academy's courses are grouped wherever they are listed
// (academy/web/src/data/course-groups.ts, and the Arete app's copy in
// lib/academyGroups.ts): the Stoic courses in one group, the book seminars
// in "Reading deeply", and a new book seminar joining that group by its id
// alone.
//
// Both modules are plain TypeScript with no imports that run, so Node loads
// them directly (type stripping, Node 22.18 or later). On an older Node the
// tests are skipped.
//
//   cd server && node --test tests/course-groups.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '../..');
const CAN_LOAD_TS = !!process.features.typescript;
const load = rel => import(pathToFileURL(path.join(ROOT, rel)).href);
const loadGroups = () => load('academy/web/src/data/course-groups.ts');
const loadCatalog = () => load('academy/web/src/data/catalog.ts');
const loadApp = () => load('lib/academyGroups.ts');
const opts = { skip: CAN_LOAD_TS ? false : 'this Node cannot load TypeScript directly' };

const SEMINARS = [{ id: 'sem-801' }, { id: 'sem-802' }, { id: 'sem-803' }];
const ids = sections => sections.flatMap(s => s.courses.map(c => c.id));

test('the catalog falls into two groups, the book seminars apart from the Stoic courses', opts, async () => {
  const G = await loadGroups();
  const { CATALOG_COURSES } = await loadCatalog();
  const grouped = G.groupCourses([...CATALOG_COURSES, ...SEMINARS]);

  assert.deepEqual(grouped.map(g => g.group.id), ['stoic', 'reading-deeply']);
  assert.equal(grouped[1].group.title, 'Reading deeply');
  assert.deepEqual(ids(grouped[1].sections), ['sem-801', 'sem-802', 'sem-803']);
  // No book seminar among the Stoic courses, and no fixed course among the books.
  assert.ok(ids(grouped[0].sections).every(id => !id.startsWith('sem-')));

  // Every course is listed exactly once.
  const all = grouped.flatMap(g => ids(g.sections));
  assert.equal(all.length, CATALOG_COURSES.length + SEMINARS.length);
  assert.equal(new Set(all).size, all.length);
});

test('the Stoic group keeps the sequence, logic and the languages in program order', opts, async () => {
  const G = await loadGroups();
  const { CATALOG_COURSES } = await loadCatalog();
  const [stoic] = G.groupCourses(CATALOG_COURSES);
  const byTitle = Object.fromEntries(stoic.sections.map(s => [s.title, s.courses.map(c => c.id)]));
  assert.deepEqual(byTitle['The doctoral sequence'], ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-706', 'phil-707']);
  assert.deepEqual(byTitle['Logic'], ['phil-705', 'phil-801']);
  assert.deepEqual(byTitle['Languages'], ['grek-101', 'latn-101', 'grek-201', 'latn-201']);
});

test('a new book seminar joins Reading deeply by its id alone', opts, async () => {
  const G = await loadGroups();
  assert.equal(G.courseTrack('sem-804'), 'seminar');
  assert.equal(G.courseTrack('sem-1001'), 'seminar');
  const grouped = G.groupCourses([{ id: 'phil-701' }, ...SEMINARS, { id: 'sem-804' }]);
  assert.deepEqual(ids(grouped.find(g => g.group.id === 'reading-deeply').sections), ['sem-801', 'sem-802', 'sem-803', 'sem-804']);
  // An id that only looks like a seminar is not one.
  assert.equal(G.courseTrack('sem-abc'), 'core');
  assert.equal(G.isSeminarTrackId('seminar-801'), false);
});

test('a member who can see no book seminar sees no Reading deeply heading', opts, async () => {
  const G = await loadGroups();
  const { CATALOG_COURSES } = await loadCatalog();
  assert.deepEqual(G.groupCourses(CATALOG_COURSES).map(g => g.group.id), ['stoic']);
  assert.deepEqual(G.groupCourses([]), []);
});

test('a book seminar card says so, and the admin sees a draft marked', opts, async () => {
  const G = await loadGroups();
  assert.equal(G.seminarTerm('published'), 'Book seminar');
  assert.equal(G.seminarTerm('draft'), 'Book seminar · draft');
});

test("the app's built-in groups match the site's", opts, async () => {
  const G = await loadGroups();
  const A = await loadApp();
  assert.deepEqual(A.DEFAULT_COURSE_GROUPS, G.COURSE_GROUPS);
});

test('the app groups by what the site sends, and falls back when it cannot', opts, async () => {
  const G = await loadGroups();
  const A = await loadApp();
  const courses = [
    { id: 'phil-701', track: 'core' }, { id: 'phil-705', track: 'logic' },
    { id: 'grek-101', track: 'language' }, { id: 'sem-801', track: 'seminar' },
  ];
  const shape = grouped => grouped.map(g => [g.title, g.sections.map(s => [s.title, s.courses.map(c => c.id)])]);
  const builtIn = [
    ['Stoic courses', [['The doctoral sequence', ['phil-701']], ['Logic', ['phil-705']], ['Languages', ['grek-101']]]],
    ['Reading deeply', [['', ['sem-801']]]],
  ];

  // What the site sends today.
  assert.deepEqual(shape(A.groupAcademyCourses(courses, G.COURSE_GROUPS)), builtIn);

  // A rename or a move on the site reaches the app with no update.
  const moved = [
    { id: 'stoic', title: 'The Stoic program', note: '', sections: [{ title: '', tracks: ['core', 'logic'] }] },
    { id: 'languages', title: 'Greek and Latin', note: '', sections: [{ title: '', tracks: ['language'] }] },
    { id: 'reading-deeply', title: 'Reading deeply', note: 'x', sections: [{ title: '', tracks: ['seminar'] }] },
  ];
  assert.deepEqual(shape(A.groupAcademyCourses(courses, moved)), [
    ['The Stoic program', [['', ['phil-701', 'phil-705']]]],
    ['Greek and Latin', [['', ['grek-101']]]],
    ['Reading deeply', [['', ['sem-801']]]],
  ]);

  // An older site deploy (no groups), a malformed list, and a list that
  // leaves a track out all fall back, so no course drops off the screen.
  for (const sent of [undefined, null, [], 'groups', [{ id: 'x' }], [{ id: 'x', title: 'X', note: '', sections: [{ title: '', tracks: ['core'] }] }]]) {
    assert.deepEqual(shape(A.groupAcademyCourses(courses, sent)), builtIn);
  }

  // Free member: no seminar in the catalog, so no Reading deeply heading.
  assert.deepEqual(A.groupAcademyCourses(courses.slice(0, 3), G.COURSE_GROUPS).map(g => g.id), ['stoic']);
});
