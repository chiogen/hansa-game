import { expect, test, type Page } from '@playwright/test'

async function expectStartingScreen(page: Page) {
  await expect(page.getByRole('banner')).toContainText('1 May 1370')
  await expect(page.getByRole('banner')).toContainText('100 coins')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lübeck')
  await expect(page.getByText('Rostock · 1 day by sea')).toBeVisible()

  const ship = page.getByRole('region', { name: 'Your ship' })
  await expect(ship.getByRole('heading')).toHaveText('Seewind')
  await expect(ship).toContainText('8 / 8')
  await expect(ship).toContainText('0 / 10')
  await expect(ship).toContainText('Hold empty')

  const stock = page.getByRole('table', { name: 'Goods in stock' })
  await expect(stock.getByRole('columnheader')).toHaveText([
    'Goods', /Lübeck.*1 May 1370/, /Rostock.*1 May 1370/,
  ])
  await expect(stock.getByRole('rowheader')).toHaveText(['Grain', 'Lumber'])
  await expect(stock.getByRole('cell')).toHaveText(['30', '10', '10', '30'])
}

test('the first voyage starts in Lübeck and New Game resets the view', async ({ page }) => {
  await page.goto('/')
  await expectStartingScreen(page)
  await expect(page.getByRole('row', { name: /Lumber/ })).toBeInViewport({ ratio: 1 })

  await page.getByRole('button', { name: 'Daily flow' }).click()
  const flow = page.getByRole('table', { name: 'Daily production and consumption' })
  await expect(flow.getByRole('cell')).toHaveText(['+4−2', '+1−3', '+1−3', '+4−2'])

  const restart = page.getByRole('button', { name: 'New Game', exact: true })
  await restart.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(flow).toBeVisible()
  await restart.click()
  await page.getByRole('button', { name: 'Start new game' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expectStartingScreen(page)
})

test('the starting screen fits a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/')
  await expectStartingScreen(page)
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})
