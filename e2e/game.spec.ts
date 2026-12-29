import { expect, test, type Page } from '@playwright/test';

/** Fail on anything the browser complains about, and on sideways scrolling. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  return problems;
}

async function fits(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function enter(page: Page, name: string, button = 'Start playing'): Promise<void> {
  await page.getByLabel('What should your rivals call you?').fill(name);
  await page.getByRole('button', { name: button }).click();
}

async function createLeague(page: Page, name: string): Promise<void> {
  await page.getByRole('link', { name: 'Start a league' }).click();
  await page.getByLabel('League name').fill(name);
  await page.getByText('Top two').click();
  await fits(page);
  await page.getByRole('button', { name: 'Create league' }).click();
  await expect(page.getByRole('button', { name: 'Start the draft' })).toBeVisible();
}

/** The queue sits beside the stocks on a wide screen and behind a switch on a phone. */
async function autopilot(page: Page): Promise<void> {
  const side = page.getByRole('button', { name: 'Your team and queue' });
  if (await side.isVisible()) await side.click();
  await page.getByRole('checkbox', { name: 'Pick for me' }).click();
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();

test('a season from draft to trophy', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await fits(page);
  await enter(page, 'Robin');
  await createLeague(page, 'Sunday Night Stocks');

  await page.getByRole('button', { name: 'Start the draft' }).click();
  const draft = page.getByRole('button', { name: /^Draft / }).first();
  await expect(draft).toBeVisible({ timeout: 30_000 });
  await fits(page);
  await draft.click();
  await expect(page.getByText('Last pick')).toBeVisible();
  await fits(page);
  await autopilot(page);
  const lineup = page.getByRole('button', { name: 'Set your lineup' });
  await expect(lineup).toBeVisible({ timeout: 60_000 });

  // Swap the captain. The old one goes back to being a plain starter.
  await lineup.click();
  const starter = page
    .locator('fieldset')
    .filter({ has: page.getByLabel('Start', { exact: true }).and(page.locator(':checked')) })
    .first();
  const label = await starter.locator('legend').textContent();
  await starter.getByText('Captain').click();
  await expect(
    page.getByRole('group', { name: label! }).getByRole('radio', { name: 'Captain' }),
  ).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Captain', checked: true })).toHaveCount(1);
  await fits(page);

  // Sign a free agent before the week locks.
  await tab(page, 'Players');
  const pickup = page.getByRole('list', { name: 'Stocks' }).getByRole('button').first();
  await pickup.click();
  await page.getByLabel('Drop from your team').selectOption({ index: 9 });
  await page.getByRole('button', { name: /^Sign / }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await tab(page, 'Matchup');
  await page.getByRole('button', { name: /^Lock lineups/ }).click();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next day' }).click();
  await fits(page);

  const over = page.getByRole('button', { name: 'Start season 2' });
  const lock = page.getByRole('button', { name: /^Lock lineups/ });
  for (let week = 1; week <= 5; week++) {
    await page.getByRole('button', { name: 'Finish the week' }).click();
    await expect(lock.or(over)).toBeVisible();
    if (await lock.isVisible()) await lock.click();
  }
  await expect(over).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trophy cabinet' })).toBeVisible();
  await tab(page, 'League');
  await expect(page.getByRole('heading', { name: 'Standings' })).toBeVisible();
  await fits(page);

  await page.getByRole('link', { name: /^Inbox/ }).click();
  await expect(page.getByText(/won Sunday Night Stocks/)).toBeVisible();
  expect(problems).toEqual([]);
});

test('a friend joins from a link and they talk', async ({ page, browser }) => {
  await page.goto('/');
  await enter(page, 'Sam');
  await createLeague(page, 'Lunch Break League');
  const code = await page.locator('p.score').first().textContent();

  const context = await browser.newContext();
  const friend = await context.newPage();
  await friend.goto(`/join/${code}`);
  await expect(friend.getByRole('heading', { name: 'Lunch Break League' })).toBeVisible();
  await enter(friend, 'Alex', 'Continue');
  await friend.getByRole('button', { name: /^Join/ }).click();
  await expect(friend.getByText('The commissioner starts the draft')).toBeVisible();

  await expect(page.getByText('Team Alex').first()).toBeVisible({ timeout: 20_000 });
  await tab(friend, 'Chat');
  await friend.getByLabel('Message', { exact: true }).fill('You are going down');
  await friend.getByRole('button', { name: 'Send' }).click();
  await tab(page, 'Chat');
  await expect(page.getByText('You are going down')).toBeVisible({ timeout: 20_000 });
  await context.close();
});

test('practice trading, a lesson and a badge', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/');
  await enter(page, 'Kim');
  await page.getByRole('link', { name: /^Practice portfolio/ }).click();
  await page.getByLabel('Search stocks').fill('KO');
  await page.getByRole('list', { name: 'Stocks' }).getByRole('button').first().click();
  await page.getByLabel('Shares').fill('10');
  await page.getByRole('button', { name: /^Buy / }).click();
  await expect(page.getByText(/^Bought/)).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  const chart = page.getByRole('img', { name: /compared with the S&P 500/ });
  await expect(chart).toBeVisible();
  // The chart must fill its column, not the width it had before there was anything to draw.
  expect((await chart.boundingBox())!.width).toBeGreaterThan(300);
  await fits(page);

  await page.getByRole('link', { name: 'Learn', exact: true }).click();
  await page.getByText('What a share is').click();
  await page.getByRole('button', { name: 'Company B' }).click();
  await expect(page.getByText('Not quite')).toBeVisible();
  await page.getByRole('button', { name: 'Company A' }).click();
  await expect(page.getByText('Right.')).toBeVisible();
  await expect(page.getByText('Opening bell, earned')).toBeVisible();
  await fits(page);
  expect(problems).toEqual([]);
});

test('the lineup and tabs work from the keyboard', async ({ page }) => {
  await page.goto('/');
  await enter(page, 'Jo');
  await createLeague(page, 'Keys Only');
  await page.getByRole('tab', { name: 'Lobby' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'League' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Standings' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  const stock = page.getByRole('list', { name: 'Stocks' }).getByRole('button').first();
  await stock.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(stock).toBeFocused();
});
