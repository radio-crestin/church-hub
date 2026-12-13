import { expect, test } from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { SyncService } from './helpers/sync-service'

/**
 * The admin panel speaks the app's languages: a browser in Romanian gets
 * it in Romanian, from the sign-in (and why an account was refused) to the
 * sidebar, the sections and the API's errors, shown by their code in the
 * panel's words. Its switch shows it in English, saved like the app's own
 * language choice. Against the self-hosted backend, Google and the bucket
 * stood in for.
 */

const ADMIN = { sub: 'google-ro-admin', email: 'ro.admin@example.com' }
const NOBODY = { sub: 'google-ro-nobody', email: 'ro.nobody@example.com' }

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()

/** The admin panel's bucket (backups and its audit log), as the backend is given it. */
const backupEnv = (endpoint: string) => ({
  BACKUP_SECRET: 'e2e-ro-backup-secret',
  BACKUP_KEY_SECRET: 'e2e-ro-backup-key-secret',
  BACKUP_S3_ENDPOINT: endpoint,
  BACKUP_S3_BUCKET: 'church-hub-backups',
  BACKUP_S3_REGION: 'us-east-1',
  BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
  BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
})

test.describe
  .serial('The admin panel in Romanian', () => {
    test.setTimeout(180_000)

    test.beforeAll(async () => {
      test.setTimeout(300_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ...backupEnv(s3.endpoint),
        ADMIN_EMAILS: ADMIN.email,
        // The panel at the service's own address (/admin).
        PUBLIC_BASE_URL: service.url,
        ADMIN_PUBLIC_BASE: service.url,
      })
    })

    test.afterAll(async () => {
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('signs in, shows every section and its errors in Romanian, and switches to English', async ({
      browser,
    }) => {
      const context = await browser.newContext({ locale: 'ro-RO' })
      const page = await context.newPage()
      await page.goto(`${service.url}/admin`)

      // The sign-in, and an account Google signed in that may not use the panel.
      await expect(page.locator('html')).toHaveAttribute('lang', 'ro')
      await expect(
        page.getByRole('heading', {
          name: 'Conectează-te la panoul de administrare',
        }),
      ).toBeVisible()
      const signIn = page.getByRole('link', { name: 'Conectează-te cu Google' })
      google.account = NOBODY
      await signIn.click()
      await expect(page.getByRole('alert')).toHaveText(
        'Acest cont Google nu are acces la panoul de administrare. Conectează-te cu alt cont.',
      )
      expect(new URL(page.url()).hash).toBe('')

      google.account = ADMIN
      await signIn.click()
      await expect(page.locator('#adminEmail')).toHaveText(ADMIN.email)

      // The sidebar and the overview.
      const nav = page.getByRole('navigation', { name: 'Secțiunile panoului' })
      for (const section of [
        'Prezentare generală',
        'Biserici',
        'Biblioteci distribuite',
        'Verificarea bibliotecii',
        'Copii de rezervă în cloud',
        'Jurnal de audit',
      ]) {
        await expect(nav.getByRole('link', { name: section })).toBeVisible()
      }
      const title = page.getByRole('heading', { level: 1 })
      await expect(title).toHaveText('Prezentare generală')
      await expect(page).toHaveTitle(
        'Prezentare generală · Administrare Church Hub',
      )
      await expect(page.getByText('Cântări de verificat')).toBeVisible()
      await expect(page.locator('#overviewAudit')).toContainText('S-a conectat')

      // Churches, curation and cloud backup accounts.
      await nav.getByRole('link', { name: 'Biserici' }).click()
      await expect(
        page.getByRole('searchbox', { name: 'Caută biserici' }),
      ).toBeVisible()
      await expect(
        page.getByRole('columnheader', { name: 'Ultima modificare' }),
      ).toBeVisible()
      await expect(
        page.getByText('Alege o biserică ca să-i vezi detaliile.'),
      ).toBeVisible()

      await nav.getByRole('link', { name: 'Verificarea bibliotecii' }).click()
      await expect(
        page.getByRole('button', { name: 'Cântări trimise' }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expect(
        page.getByRole('columnheader', { name: 'Posibil duplicat' }),
      ).toBeVisible()

      await nav.getByRole('link', { name: 'Copii de rezervă în cloud' }).click()
      await expect(
        page.getByRole('columnheader', { name: 'Spațiu folosit' }),
      ).toBeVisible()
      await expect(
        page.getByText(
          'Conturile pentru copii de rezervă în cloud apar aici după prima conectare.',
        ),
      ).toBeVisible()
      await expect(page.locator('#pageInfo')).toHaveText(
        'Pagina 1 din 1 · 0 conturi',
      )

      // An API error, by its code, in the panel's words; then a retry.
      await page.route('**/admin/api/audit?*', (route) =>
        route.fulfill({
          status: 429,
          json: { error: 'Too many requests', code: 'rate_limited' },
        }),
      )
      await nav.getByRole('link', { name: 'Jurnal de audit' }).click()
      const audit = page.locator('#audit')
      await expect(audit).toContainText(
        'Nu s-a putut încărca jurnalul de audit. Prea multe cereri. Așteaptă puțin și încearcă din nou.',
      )
      await page.unroute('**/admin/api/audit?*')
      await audit.getByRole('button', { name: 'Încearcă din nou' }).click()
      await expect(audit).toContainText('S-a conectat')
      await expect(page.locator('#auditLimit option').first()).toHaveText(
        'Ultimele 100',
      )

      // The switch: the panel in English, saved as the app's language.
      await nav.getByRole('button', { name: 'English' }).click()
      await expect(title).toHaveText('Audit log')
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      const navEN = page.getByRole('navigation', { name: 'Admin sections' })
      await expect(navEN.getByRole('link', { name: 'Overview' })).toBeVisible()
      await expect(navEN.getByRole('button', { name: 'Română' })).toBeVisible()
      expect(
        await page.evaluate(() => localStorage.getItem('church-hub-language')),
      ).toBe('en')
      await context.close()
    })
  })
