import { expect, test, type Page } from '@playwright/test'

// The 7 required flows, end to end against the production build at iPhone
// viewport: onboarding, choose language, complete lesson, review due cards,
// view analytics, switch language, resume after reload. Plus offline reload.

/**
 * Answers whatever exercise is on screen; wrong answers are fine (they
 * re-queue, capped). Every action is non-fatal: if the app transitions to
 * the feedback banner mid-click, this returns and the next iteration
 * handles the banner.
 */
async function answerOneItem(page: Page): Promise<void> {
  const softClick = (locator: ReturnType<Page['locator']>) =>
    locator.click({ timeout: 4000 }).then(() => true, () => false)

  // feedback banner first — and wait briefly for one, since a submission
  // may still be in flight from the previous action
  const feedbackContinue = page
    .locator('div.fixed')
    .filter({ hasText: /Correct|Not quite|Right,/ })
    .getByRole('button', { name: 'Continue' })
  const bannerAppeared = await feedbackContinue
    .waitFor({ state: 'visible', timeout: 700 })
    .then(() => true, () => false)
  if (bannerAppeared) {
    await softClick(feedbackContinue)
    return
  }

  const showAnswer = page.getByRole('button', { name: 'Show answer' })
  if (await showAnswer.isVisible().catch(() => false)) {
    if (await softClick(showAnswer))
      await softClick(page.getByRole('button', { name: 'Good', exact: true }))
    return
  }

  for (const label of ['Continue', 'Got it, quiz me', 'Done writing', 'Done practicing']) {
    const button = page.getByRole('button', { name: label, exact: true })
    if (await button.isVisible().catch(() => false)) {
      await softClick(button)
      return
    }
  }

  const checkButton = page.getByRole('button', { name: 'Check', exact: true })

  // ordering: move every pool chip into the answer, then check
  const pool = page.getByTestId('token-pool')
  if ((await pool.count()) > 0) {
    for (let i = 0; i < 12 && (await pool.count()) > 0; i++) {
      if (!(await softClick(pool.first()))) return
      await page.waitForTimeout(30)
    }
    await softClick(checkButton)
    return
  }

  const input = page.getByPlaceholder('Your answer')
  if (await input.isVisible().catch(() => false)) {
    await input.fill('x').catch(() => undefined)
    await softClick(checkButton)
    return
  }

  // multiple choice: options are full-width card buttons
  const option = page.locator('main button.w-full.rounded-card').first()
  if (await option.isVisible().catch(() => false)) {
    await softClick(option)
    return
  }

  throw new Error('no answerable control found on screen')
}

async function runUntil(page: Page, done: () => Promise<boolean>, maxSteps = 150): Promise<void> {
  for (let i = 0; i < maxSteps; i++) {
    if (await done()) return
    await answerOneItem(page)
    await page.waitForTimeout(50)
  }
  throw new Error(`session did not finish within ${maxSteps} steps`)
}

test('the 7 required flows', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept())

  // ---- flow 1: onboarding (+ flow 2: choose language) ----------------------
  await page.goto('/')
  await expect(page.getByText('install Lingua on your home screen')).toBeVisible()
  await page.getByRole('button', { name: /Continue here anyway/ }).click()
  await page.getByRole('button', { name: /French/ }).click()
  await page.getByRole('button', { name: /Starting fresh/ }).click()
  await page.getByRole('button', { name: /Casual/ }).click()
  await expect(page.getByRole('button', { name: 'Start session' })).toBeVisible()
  await expect(page.getByText('French', { exact: true })).toBeVisible()

  // ---- flow 3: complete a full lesson --------------------------------------
  await page.getByRole('button', { name: 'Start session' }).click()
  await expect(page.getByText(/\d+\/\d+/)).toBeVisible()
  await runUntil(page, () => page.getByText('Session done').isVisible().catch(() => false))
  await expect(page.getByText('accuracy')).toBeVisible()
  await page.getByRole('button', { name: 'Back to home' }).click()

  // ---- load demo data so reviews + analytics have history -------------------
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Load demo data' }).click()
  await expect(page.getByText('Demo data loaded', { exact: false })).toBeVisible()

  // ---- flow 4: review due cards (demo backlog is due) -----------------------
  await page.getByRole('button', { name: 'Home' }).click()
  const startButton = page.getByRole('button', { name: /Start session|Resume session/ })
  await expect(startButton).toBeVisible()
  await startButton.click()
  await expect(page.getByText(/\d+\/\d+/)).toBeVisible()
  await answerOneItem(page)
  await answerOneItem(page)
  await answerOneItem(page)

  // ---- flow 7: resume after reload ------------------------------------------
  await page.reload()
  await expect(page.getByRole('button', { name: 'Resume session' })).toBeVisible()
  await page.getByRole('button', { name: 'Resume session' }).click()
  const counter = page.getByText(/\d+\/\d+/)
  await expect(counter).toBeVisible()
  const text = await counter.textContent()
  const position = Number(text?.split('/')[0])
  expect(position).toBeGreaterThan(1) // picked up mid-queue, not restarted
  await page.getByRole('button', { name: 'Leave session' }).click()

  // ---- flow 5: view analytics ------------------------------------------------
  await page.getByRole('button', { name: 'Progress' }).click()
  await expect(page.getByText('Estimated level')).toBeVisible()
  await expect(page.getByText('Accuracy by skill')).toBeVisible()
  await expect(page.getByText('Retention by level')).toBeVisible()
  await expect(page.getByText('Consistency')).toBeVisible()
  await expect(page.getByText('Response times')).toBeVisible()
  await expect(page.getByText('Path to B2:')).toBeVisible()

  // library renders content too (browse/search)
  await page.getByRole('button', { name: 'Library' }).click()
  await expect(page.getByText(/Words \(\d+\)/)).toBeVisible()
  await page.getByPlaceholder('Search words or grammar').fill('bonjour')
  await expect(page.getByText('hello', { exact: false }).first()).toBeVisible()

  // ---- flow 6: switch language -------------------------------------------------
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Afrikaans', exact: true }).click()
  await page.getByRole('button', { name: 'Home' }).click()
  await expect(page.getByText('Afrikaans', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Start session|Resume session/ })).toBeVisible()

  // ---- offline reload (service worker precache) ---------------------------------
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: /Start session|Resume session/ })).toBeVisible({
    timeout: 15_000,
  })
  await page.context().setOffline(false)
})
