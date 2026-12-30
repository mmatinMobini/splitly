import { expect, type Page } from '@playwright/test';

export type DemoAccountName = 'Alex Morgan' | 'Sam Rivera' | 'Priya Shah';

const DEMO_EMAILS: Record<DemoAccountName, string> = {
  'Alex Morgan': 'alex@splitly.demo',
  'Sam Rivera': 'sam@splitly.demo',
  'Priya Shah': 'priya@splitly.demo',
};

/** Signs in through the login form using the demo quick-fill panel. */
export async function signInAsDemo(page: Page, name: DemoAccountName): Promise<void> {
  await page.goto('/login');
  await page
    .getByRole('button', { name: `Use demo account for ${name}` })
    .click();
  await expect(page.getByLabel('Email')).toHaveValue(DEMO_EMAILS[name]);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your groups' })).toBeVisible();
}

/**
 * Signs in with typed credentials. Used for demo users that are not on the
 * quick-fill panel (Jordan and Mia).
 */
export async function signInWithCredentials(
  page: Page,
  email: string,
  password = 'splitly123',
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Signs out from the Account screen, which works on both desktop and mobile layouts. */
export async function signOutViaAccount(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Account' }).click();
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to settle up' }),
  ).toBeVisible();
}

/** Opens the Lisbon Trip expense tab and waits for the seeded ledger. */
export async function openLisbonExpenses(page: Page): Promise<void> {
  await page.goto('/groups/g-lisbon?tab=expenses');
  await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Welcome dinner at Time Out' }),
  ).toBeVisible();
}
