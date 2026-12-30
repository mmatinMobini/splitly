import { expect, test } from '@playwright/test';
import { openLisbonExpenses, signInAsDemo } from './helpers';

test.describe('expenses', () => {
  test('adds an equal-split expense and shows deterministic remainder shares', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await openLisbonExpenses(page);

    await page.getByRole('button', { name: 'Add expense' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add an expense' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Description').fill('Tram passes');
    await dialog.getByLabel('Amount (EUR)').fill('10.01');
    await expect(dialog.getByText('4 participants selected')).toBeVisible();
    for (const name of ['Alex Morgan', 'Sam Rivera', 'Jordan Lee', 'Priya Shah']) {
      await expect(
        dialog.getByRole('checkbox', { name: new RegExp(name) }),
      ).toBeChecked();
    }
    await dialog.getByRole('button', { name: 'Add expense' }).click();

    await expect(page.getByText('Expense added.')).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('5 expenses in EUR')).toBeVisible();

    const row = page
      .locator('li')
      .filter({ has: page.getByRole('heading', { name: 'Tram passes' }) });
    await expect(row).toBeVisible();
    await expect(row.getByText('€10.01')).toBeVisible();
    await expect(row.getByText('Equal split')).toBeVisible();
    // €10.01 / 4 = €2.5025: the leftover cent goes to the earliest join order.
    await expect(
      row.getByText(
        'Alex Morgan €2.51 · Sam Rivera €2.50 · Jordan Lee €2.50 · Priya Shah €2.50',
      ),
    ).toBeVisible();
  });

  test('blocks an incomplete exact split, distributes evenly on request, and saves', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await openLisbonExpenses(page);

    await page.getByRole('button', { name: 'Add expense' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add an expense' });
    await dialog.getByLabel('Description').fill('Fado museum tickets');
    await dialog.getByLabel('Amount (EUR)').fill('45.00');
    await dialog.getByRole('button', { name: 'Exact amounts' }).click();

    // Saving before every selected participant has an exact amount is rejected.
    await dialog.getByRole('button', { name: 'Add expense' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Fix the highlighted shares.',
    );
    const alexShare = dialog.getByLabel('Exact amount for Alex Morgan');
    await expect(alexShare).toHaveValue('');
    await expect(alexShare).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Distribute evenly' }).click();
    // €45.00 / 4 = €11.25, filled through the same financial engine.
    for (const name of ['Alex Morgan', 'Sam Rivera', 'Jordan Lee', 'Priya Shah']) {
      await expect(dialog.getByLabel(`Exact amount for ${name}`)).toHaveValue(
        '11.25',
      );
    }

    await dialog.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByText('Expense added.')).toBeVisible();
    await expect(dialog).toBeHidden();

    const row = page
      .locator('li')
      .filter({ has: page.getByRole('heading', { name: 'Fado museum tickets' }) });
    await expect(row.getByText('€45.00')).toBeVisible();
    await expect(row.getByText('Exact amounts')).toBeVisible();
  });

  test('edits an expense and soft-deletes another from the ledger', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await openLisbonExpenses(page);

    await page.getByRole('button', { name: 'Edit Tram 28 tickets' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit expense' });
    const description = editDialog.getByLabel('Description');
    await expect(description).toHaveValue('Tram 28 tickets');
    await description.fill('Tram 28 tickets and funicular');
    await editDialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(page.getByText('Expense updated.')).toBeVisible();
    await expect(editDialog).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Tram 28 tickets and funicular' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Tram 28 tickets', exact: true }),
    ).toHaveCount(0);

    await page
      .getByRole('button', { name: 'Delete Pastéis & coffee in Belém' })
      .click();
    const deleteDialog = page.getByRole('dialog', {
      name: 'Delete this expense?',
    });
    await expect(
      deleteDialog.getByText(
        '“Pastéis & coffee in Belém” (€12.70) will be removed from all balances.',
      ),
    ).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Delete expense' }).click();

    await expect(page.getByText('Expense deleted.')).toBeVisible();
    await expect(deleteDialog).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Pastéis & coffee in Belém' }),
    ).toHaveCount(0);
    await expect(page.getByText('3 expenses in EUR')).toBeVisible();
  });

  test('pauses saving while offline and re-enables it after reconnecting', async ({
    page,
    context,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await openLisbonExpenses(page);

    await context.setOffline(true);
    await expect(
      page.getByText(/You are offline\. Changes are paused/),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Add expense' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add an expense' });
    await expect(
      dialog.getByText(
        'You are offline. Saving is disabled until the connection returns.',
      ),
    ).toBeVisible();
    const saveButton = dialog.getByRole('button', { name: 'Add expense' });
    await expect(saveButton).toBeDisabled();

    await context.setOffline(false);
    await expect(saveButton).toBeEnabled();
    await expect(
      page.getByText(/You are offline\. Changes are paused/),
    ).toHaveCount(0);
  });

  test('refreshes another open tab when an expense is added (live updates)', async ({
    page,
    context,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await openLisbonExpenses(page);

    // A second tab in the same browser shares the demo database and session, so
    // writes in one tab reach the other through storage events and cache invalidation.
    const secondTab = await context.newPage();
    await secondTab.goto('/groups/g-lisbon?tab=expenses');
    await expect(
      secondTab.getByRole('heading', { name: 'Welcome dinner at Time Out' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Add expense' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add an expense' });
    await dialog.getByLabel('Description').fill('Live sync ferry');
    await dialog.getByLabel('Amount (EUR)').fill('24.00');
    await dialog.getByRole('button', { name: 'Add expense' }).click();
    await expect(page.getByText('Expense added.')).toBeVisible();

    await expect(
      secondTab.getByRole('heading', { name: 'Live sync ferry' }),
    ).toBeVisible();
    await secondTab.close();
  });
});
