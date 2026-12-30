import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signOutViaAccount } from './helpers';

test.describe('authentication', () => {
  test('protects app routes, signs in with demo credentials, and signs out', async ({
    page,
  }) => {
    await page.goto('/groups');
    await expect(page).toHaveURL(/\/login\?next=%2Fgroups$/);
    await expect(
      page.getByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Explore with a demo account' }),
    ).toBeVisible();

    await page
      .getByRole('button', { name: 'Use demo account for Alex Morgan' })
      .click();
    await expect(page.getByLabel('Email')).toHaveValue('alex@splitly.demo');
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue(
      'splitly123',
    );

    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(/\/groups$/);
    await expect(
      page.getByRole('heading', { name: 'Your groups' }),
    ).toBeVisible();
    await expect(page.getByText('Welcome back, Alex.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Lisbon Trip/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Apartment 4B/ })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Priya's Birthday Dinner/ }),
    ).toBeVisible();

    await signOutViaAccount(page);
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/groups');
    await expect(page).toHaveURL(/\/login\?next=%2Fgroups$/);
  });

  test('shows a form error for incorrect credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('alex@splitly.demo');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText(
      'Incorrect email or password.',
    );
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeVisible();
  });

  test('validates sign-up fields and creates a demo account straight into an empty workspace', async ({
    page,
  }) => {
    await page.goto('/signup');
    await expect(
      page.getByRole('heading', { name: 'Create your account' }),
    ).toBeVisible();

    // Client-side validation fires before any request is made.
    await page.getByLabel('Display name').fill('Riley Quinn');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();

    await page.getByLabel('Email').fill('riley@splitly.demo');
    await page.getByLabel('Password', { exact: true }).fill('splitly123');
    await page.getByLabel('Confirm password').fill('splitly123');
    await page.getByRole('button', { name: 'Create account' }).click();

    // Demo mode signs the new account in immediately; it starts with no groups.
    await expect(page).toHaveURL(/\/groups$/);
    await expect(
      page.getByRole('heading', { name: 'Your groups' }),
    ).toBeVisible();
    await expect(page.getByText('No groups yet')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Create your first group' }),
    ).toBeVisible();
  });

  test('login page has no automatically detectable accessibility violations', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(
      page.getByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    expect(results.violations).toEqual([]);
  });
});
