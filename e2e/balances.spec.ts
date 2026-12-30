import { expect, test } from '@playwright/test';
import { signInAsDemo } from './helpers';

test.describe('balances and settlements', () => {
  test('lets the counterparty confirm a pending payment and moves it to confirmed', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon?tab=balances');

    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Who owes whom' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Member balances' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Payment history' })).toBeVisible();

    // Jordan recorded an €80.00 payment to Alex; Alex is the counterparty.
    const row = page.locator('li').filter({ hasText: '€80.00' });
    await expect(row.getByText('Pending confirmation')).toBeVisible();
    await expect(
      row.getByRole('button', { name: 'Cancel pending payment' }),
    ).toHaveCount(0);

    await row.getByRole('button', { name: 'Confirm payment' }).click();

    await expect(
      page.getByText('Payment confirmed. Balances are updated.'),
    ).toBeVisible();
    await expect(row.getByText('Confirmed', { exact: true })).toBeVisible();
    await expect(page.getByText('Pending confirmation')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Confirm payment' }),
    ).toHaveCount(0);
  });

  test('records a pending payment that is clearly labelled as waiting for the counterparty', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon?tab=balances');
    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();

    await page.getByRole('button', { name: 'Record payment' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record a payment' });
    await expect(dialog.getByLabel('Who paid')).toHaveValue('u-alex');
    await dialog.getByLabel('Who received').selectOption('u-sam');
    await dialog.getByLabel('Amount (EUR)').fill('12.50');
    await dialog.getByRole('button', { name: 'Record payment' }).click();

    await expect(
      page.getByText('Payment recorded. Waiting for Sam Rivera to confirm.'),
    ).toBeVisible();
    await expect(dialog).toBeHidden();

    const row = page.locator('li').filter({ hasText: '€12.50' });
    await expect(row.getByText('Pending confirmation')).toBeVisible();
    // The creator cannot confirm their own pending payment.
    await expect(
      row.getByRole('button', { name: 'Confirm payment' }),
    ).toHaveCount(0);
    await expect(
      row.getByRole('button', { name: 'Cancel pending payment' }),
    ).toBeVisible();

    await row.getByRole('button', { name: 'Cancel pending payment' }).click();
    await expect(page.getByText('Pending payment cancelled.')).toBeVisible();
    await expect(row.getByText('Cancelled', { exact: true })).toBeVisible();
    await expect(
      row.getByRole('button', { name: 'Cancel pending payment' }),
    ).toHaveCount(0);
  });

  test('warns when a payment exceeds current net balances but still allows it', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon?tab=balances');
    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();

    await page.getByRole('button', { name: 'Record payment' }).click();
    const dialog = page.getByRole('dialog', { name: 'Record a payment' });
    const warning = dialog.getByText(/More than the current net balances suggest/);

    // Seeded net balances: Sam owes Alex, so the creditor paying the debtor is flagged.
    await dialog.getByLabel('Who paid').selectOption('u-alex');
    await dialog.getByLabel('Who received').selectOption('u-sam');
    await dialog.getByLabel('Amount (EUR)').fill('10.00');
    await expect(warning).toBeVisible();

    // A payment from the net debtor (Sam) to the net creditor (Alex) within both
    // balances is not flagged.
    await dialog.getByLabel('Who paid').selectOption('u-sam');
    await dialog.getByLabel('Who received').selectOption('u-alex');
    await dialog.getByLabel('Amount (EUR)').fill('66.43');
    await expect(warning).toBeHidden();

    // Paying more than Sam's €66.43 net debt is flagged, but recording stays allowed.
    await dialog.getByLabel('Amount (EUR)').fill('70.00');
    await expect(warning).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Record payment' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });

  test('prefills the settlement dialog from a suggested transfer', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon?tab=balances');
    await expect(page.getByRole('heading', { name: 'Who owes whom' })).toBeVisible();

    const suggestion = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Who owes whom' }) })
      .locator('li')
      .filter({ has: page.getByRole('button', { name: /Record suggested payment/ }) })
      .first();
    const recordButton = suggestion.getByRole('button', { name: /Record suggested payment/ });
    const label = (await recordButton.getAttribute('aria-label')) ?? '';
    const match = label.match(/from (.+) to (.+)$/);
    expect(match).not.toBeNull();

    await recordButton.click();
    const dialog = page.getByRole('dialog', { name: 'Record a payment' });
    await expect(dialog).toBeVisible();
    const fromName = match?.[1] ?? '';
    const toName = match?.[2] ?? '';
    const selected = async (selectLabel: string) =>
      dialog
        .getByLabel(selectLabel)
        .evaluate((element) => (element as HTMLSelectElement).selectedOptions[0]?.textContent?.trim());
    expect(await selected('Who paid')).toContain(fromName);
    expect(await selected('Who received')).toContain(toName);
    await expect(dialog.getByLabel('Amount (EUR)')).not.toHaveValue('');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  });
});
