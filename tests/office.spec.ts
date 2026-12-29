import { test, expect } from '@playwright/test'

test('loads a rendered office and follows the urgent agent by keyboard', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByText('DEMO')).toBeVisible()
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  const henk = page.getByRole('button', { name: /Bekijk Henk/ })
  await expect(henk).toBeVisible()
  await expect.poll(() => henk.evaluate((e) => e.style.transform)).toContain('translate')
  const initial = await henk.boundingBox()
  await page.getByRole('button', { name: 'Draai rechts' }).click()
  await expect.poll(async () => (await henk.boundingBox())?.x).not.toEqual(initial?.x)
  const rotated = await henk.boundingBox()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await henk.boundingBox())?.y).not.toEqual(rotated?.y)
  await page.getByRole('button', { name: /Mag de release/ }).press('Enter')
  const panel = page.getByRole('complementary', { name: 'Mila' })
  await expect(panel.getByText('Releaseplanning nakijken', { exact: true })).toBeVisible()
  await expect(panel.getByText('Geplande taken')).toBeVisible()
  await expect(panel.getByText('Live activiteit')).toBeVisible()
  await expect(henk).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(henk).toBeVisible()
  await henk.click()
  await expect(page.getByRole('complementary', { name: 'Henk' })).toBeVisible()
  expect(errors).toEqual([])
})

test('supports outages and a changing roster without WebGL', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
  )
  await page.goto('/')
  await expect(page.getByText(/3D is niet beschikbaar/)).toBeVisible()
  await page.getByRole('combobox').selectOption('busy')
  await expect(page.locator('.list button')).toHaveCount(12)
  await expect(page.locator('.request').first()).toContainText('Mila')
  await page.getByRole('combobox').selectOption('outage')
  await expect(page.getByRole('alert')).toContainText('Verbinding met collector verloren')
  await expect(page.getByText('Offline', { exact: true })).toHaveCount(0)
  await expect(page.locator('.list button')).toHaveCount(7)
})

test('phone starts in the lightweight roster without downloading the office', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const downloads: string[] = []
  page.on('request', (r) => downloads.push(r.url()))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Lijst' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /Finn/ }).click()
  await expect(page.getByText('Op bezoek:', { exact: false })).toBeVisible()
  expect(downloads.some((url) => url.includes('/Office-'))).toBe(false)
  expect(downloads.every((url) => new URL(url).hostname === '127.0.0.1')).toBe(true)
})
