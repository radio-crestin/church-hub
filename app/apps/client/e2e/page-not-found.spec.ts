import { expect, test } from '@playwright/test'

/**
 * An address with no page (mistyped, or an old bookmark such as /programs)
 * said only "Not Found", in English, with no way on. It now says so in the
 * app's language, with a link to the control room.
 */

test('an unknown address says the page does not exist and leads on', async ({
  page,
}) => {
  await page.goto('/programs')
  const notFound = page.getByTestId('page-not-found')
  await expect(notFound).toContainText(
    /This page doesn't exist\.|Pagina nu există\./,
  )
  await expect(page.getByText('Not Found', { exact: true })).toHaveCount(0)

  await notFound
    .getByRole('link', { name: /Open control room|Deschide pagina Proiecție/ })
    .click()
  await expect(page).toHaveURL(/\/present$/)
})
