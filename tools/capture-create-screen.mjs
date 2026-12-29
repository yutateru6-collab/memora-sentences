import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const baseUrl = process.env.APP_URL || 'http://127.0.0.1:3000';
const outDir = 'qa-create-artifacts/screenshots';
const reportPath = 'qa-create-artifacts/report.json';

await fs.mkdir(outDir, { recursive: true });
await fs.mkdir('qa-create-artifacts', { recursive: true });

const targets = [
  {
    name: 'desktop-1440x900',
    context: {
      viewport: { width: 1440, height: 900 },
      screen: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    },
  },
  {
    name: 'iphone-16',
    context: {
      viewport: { width: 393, height: 852 },
      screen: { width: 393, height: 852 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    },
  },
];

const results = [];
const errorText = error => error instanceof Error ? `${error.name}: ${error.message}` : String(error);

async function documentState(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
    horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
}

const browser = await chromium.launch({ headless: true });

for (const target of targets) {
  const result = {
    target: target.name,
    viewport: target.context.viewport,
    deviceScaleFactor: target.context.deviceScaleFactor,
    status: 'failure',
    consoleErrors: [],
    pageErrors: [],
    actions: [],
    checks: {},
    screenshots: {},
    failure: null,
  };

  const context = await browser.newContext(target.context);
  const page = await context.newPage();
  page.on('console', msg => { if (msg.type() === 'error') result.consoleErrors.push(msg.text()); });
  page.on('pageerror', err => result.pageErrors.push(String(err)));

  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const home = page.getByTestId('create-home');
    await home.waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('.readon-sample:enabled').waitFor();
    result.actions.push('open-create-home');
    await page.getByTestId('create-topic').fill('星と恐竜の学習法');
    await page.getByTestId('create-keyword').fill('星空、恐竜、英語学習');
    result.actions.push('fill-theme-and-keyword');

    await page.getByTestId('create-role').selectOption('高校教師');
    await page.getByTestId('create-trait').selectOption('完全なるポジティブ');
    await page.getByTestId('create-length').selectOption('200');
    await page.getByTestId('create-level').selectOption('CEFR B1');
    result.actions.push('change-persona-length-and-level');
    await page.getByTestId('create-level').blur();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('.create-home img')].map(img => img.decode()));
      window.scrollTo({ top: 0, behavior: 'instant' });
    });

    const summary = await home.locator('.create-home__persona-copy').innerText();
    const targetLine = await home.locator('.readon-target').innerText();
    result.checks = {
      roleVisible: summary.includes('高校教師') && await page.getByTestId('create-role').isVisible(),
      traitVisible: summary.includes('完全なるポジティブ') && await page.getByTestId('create-trait').isVisible(),
      noExtraFields: (await home.locator('input').count()) === 2,
      heroDinoLoaded: await home.locator('.create-home__hero-art').evaluate(img => img.complete && img.naturalWidth > 0),
      starThemeLoaded: await home.evaluate(node => getComputedStyle(node).backgroundImage.includes('gradient')),
      shortcuts: await home.getByRole('button',{name:'教材一覧',exact:true}).isVisible()
        && await home.getByRole('button',{name:/今日の復習/}).isVisible()
        && await home.getByRole('button',{name:/サンプルを読む/}).isVisible(),
      lengthTargets: ['200語','約10枚','3問'].every(part => targetLine.includes(part)),
      touchTargets: await home.locator('.readon-shortcuts button, .create-home__action').evaluateAll(
        buttons => buttons.length === 6 && buttons.every(button => button.getBoundingClientRect().height >= 44)
      ),
      mobileFont: !target.context.isMobile || await home.locator('select, input').evaluateAll(
        fields => fields.every(field => parseFloat(getComputedStyle(field).fontSize) >= 16)
      ),
    };

    const state = await documentState(page);
    result.document = state;
    result.url = page.url();
    result.pageTitle = await page.title();

    const prefix = `${outDir}/${target.name}-create`;
    await page.screenshot({ path: `${prefix}-viewport.png`, fullPage: false, scale: 'device' });
    await page.screenshot({ path: `${prefix}-full.png`, fullPage: true, scale: 'device' });
    await page.screenshot({ path: `${prefix}-ai-preview.jpg`, fullPage: false, type: 'jpeg', quality: 58, scale: 'css' });
    result.screenshots = {
      viewport: `${prefix}-viewport.png`,
      full: `${prefix}-full.png`,
      aiPreview: `${prefix}-ai-preview.jpg`,
    };

    const allChecksPassed = Object.values(result.checks).every(Boolean);
    if (!allChecksPassed) throw new Error(`Creation-screen visibility checks failed: ${JSON.stringify(result.checks)}`);
    if (state.horizontalOverflow) throw new Error('Creation screen has horizontal document overflow.');
    if (result.consoleErrors.length) throw new Error(`Console errors: ${result.consoleErrors.join(' | ')}`);
    if (result.pageErrors.length) throw new Error(`Page errors: ${result.pageErrors.join(' | ')}`);

    result.status = 'success';
  } catch (error) {
    result.failure = errorText(error);
    try {
      const prefix = `${outDir}/${target.name}-failure`;
      await page.screenshot({ path: `${prefix}.png`, fullPage: false, scale: 'device' });
      await page.screenshot({ path: `${prefix}.jpg`, fullPage: false, type: 'jpeg', quality: 58, scale: 'css' });
      result.screenshots.failure = `${prefix}.png`;
    } catch {}
  } finally {
    results.push(result);
    await context.close();
  }
}

await browser.close();

const status = results.every(result => result.status === 'success') ? 'success' : 'failure';
const report = {
  generatedAt: new Date().toISOString(),
  repository: process.env.QA_REPOSITORY || null,
  commitSha: process.env.QA_COMMIT_SHA || null,
  workflowRunId: process.env.QA_RUN_ID || null,
  baseUrl,
  status,
  results,
};

await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
console.log(`Saved ${reportPath} with status=${status}`);
console.log(`QA_CREATE_REPORT=${JSON.stringify(report)}`);
if (status !== 'success') process.exitCode = 1;
