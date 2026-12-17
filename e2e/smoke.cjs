// End-to-end run in a real browser: learner goes from lesson to certificate, then staff screens.
const { chromium } = require('playwright');
const base = process.env.BASE_URL || 'http://localhost:4000';
const shot = (p, n) => p.screenshot({ path: `docs/screenshots/${n}.png`, fullPage: false });
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const demo = async (role) => { await page.getByRole('button', { name: new RegExp('^' + role, 'i') }).click(); await page.getByRole('heading', { name: /Welcome/ }).waitFor(); };
  const out = async () => { await page.getByRole('button', { name: 'Sign out' }).click(); await page.getByText('One-click demo accounts').waitFor(); };
  const nav = (n) => page.getByRole('navigation').getByRole('link', { name: n }).click();
  await page.goto(base); await page.getByText('One-click demo accounts').waitFor(); await shot(page, '1-login');
  await demo('learner'); await shot(page, '2-dashboard');
  await page.getByRole('link', { name: /Web Development/ }).click();
  await page.getByRole('button', { name: 'Mark complete and continue' }).waitFor();
  await page.reload(); // session must survive a refresh
  const next = page.getByRole('button', { name: 'Mark complete and continue' });
  await next.waitFor(); await shot(page, '3-course');
  for (let i = 0; i < 2; i++) { await next.click(); await page.getByText(`${i + 2} of 3 lessons`).waitFor(); }
  await page.getByRole('link', { name: 'Start assessment' }).click();
  await page.locator('input[name=q1]').nth(2).check(); await page.locator('input[name=q2]').nth(1).check(); await page.locator('input[name=q3]').nth(0).check();
  await shot(page, '4-quiz');
  await page.getByRole('button', { name: 'Submit answers' }).click(); await page.getByText('You passed').waitFor();
  await page.getByRole('link', { name: 'Back to course' }).click();
  await page.getByRole('textbox', { name: /Answer for/ }).fill('I would use header, main and footer elements with a responsive grid.');
  await page.getByRole('button', { name: 'Submit assignment' }).click(); await page.getByText('submitted', { exact: true }).waitFor();
  await out(); await demo('instructor'); await nav('Grading');
  const card = page.locator('.card', { hasText: 'Aarav Sharma' });
  await card.getByLabel('Score out of 100').fill('91'); await card.getByLabel('Feedback').fill('Great work'); await card.getByRole('button', { name: 'Save grade' }).click();
  await card.getByRole('button', { name: 'Update grade' }).waitFor(); await shot(page, '5-grading');
  await nav('Course studio'); await page.getByPlaceholder('Title', { exact: true }).fill('Git Basics');
  await page.getByPlaceholder('Description').fill('Commits, branches and pull requests.'); await page.getByRole('button', { name: 'Create course' }).click();
  await page.getByText('Course created').waitFor(); await shot(page, '6-studio');
  await nav('Reports'); await page.getByRole('cell', { name: 'Kabir Khan' }).waitFor(); await shot(page, '7-reports');
  await out(); await demo('learner'); await nav('Certificates'); await page.getByText('Certificate of completion').waitFor(); await shot(page, '8-certificate');
  await page.getByRole('button', { name: 'Ask study assistant' }).click();
  await page.getByLabel('Your question').fill('What does a 404 status mean?'); await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByText('Sources:').waitFor(); await shot(page, '9-assistant');
  await page.setViewportSize({ width: 390, height: 800 }); await nav('Courses'); await page.getByRole('heading', { name: 'Course catalog' }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); await shot(page, '10-mobile');
  console.log(JSON.stringify({ passed: true, pageErrors: errors, mobileOverflowPx: overflow }));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
