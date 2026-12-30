import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { repository } from '../../data';
import { renderApp } from '../../test/renderApp';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

async function openGroupAsAlex(route: string) {
  renderApp([route], { asUserId: 'u-alex' });
  expect(await screen.findByRole('heading', { name: 'Lisbon Trip' })).toBeInTheDocument();
}

describe('group workspace flows', () => {
  it('lists the signed-in member groups and opens a group workspace', async () => {
    const user = userEvent.setup();
    renderApp(['/groups'], { asUserId: 'u-alex' });

    expect(
      await screen.findByRole('heading', { name: 'Your groups' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Lisbon Trip/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Apartment 4B/ })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Priya's Birthday Dinner/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Lisbon Trip/ }));

    expect(
      await screen.findByRole('heading', { name: 'Lisbon Trip' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Group sections' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      screen.getByText(/4 members · 4 expenses · All amounts in Euro/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy summary' })).toBeInTheDocument();
  });

  it('adds an equal-split expense and shows deterministic remainder shares', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=expenses');
    await screen.findByRole('heading', { name: 'Welcome dinner at Time Out' });

    // The header and the Expenses tab both offer an "Add expense" button.
    await user.click(screen.getAllByRole('button', { name: 'Add expense' })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Add an expense' });
    await user.type(within(dialog).getByLabelText('Description'), 'Tram passes');
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '10.01');

    // All four Lisbon members participate in the default equal split.
    expect(within(dialog).getByRole('checkbox', { name: /Alex Morgan/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Sam Rivera/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Jordan Lee/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Priya Shah/ })).toBeChecked();
    expect(within(dialog).getByText('4 participants selected')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Add expense' }));

    expect(await screen.findByText('Expense added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const row = (await screen.findByRole('heading', { name: 'Tram passes' })).closest('li');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('€10.01')).toBeInTheDocument();
    // €10.01 / 4 = €2.5025: the leftover cent goes to the earliest join order (Alex).
    expect(
      within(row as HTMLElement).getByText(
        /Alex Morgan €2\.51 · Sam Rivera €2\.50 · Jordan Lee €2\.50 · Priya Shah €2\.50/,
      ),
    ).toBeInTheDocument();
  });

  it('edits an expense and persists the change', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=expenses');

    await user.click(
      await screen.findByRole('button', { name: 'Edit Tram 28 tickets' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' });
    const description = within(dialog).getByLabelText('Description');
    expect(description).toHaveValue('Tram 28 tickets');

    await user.clear(description);
    await user.type(description, 'Tram 28 tickets and funicular');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Expense updated.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      await screen.findByRole('heading', {
        name: 'Tram 28 tickets and funicular',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Tram 28 tickets' }),
    ).not.toBeInTheDocument();
  });

  it('deletes an expense after confirmation and removes it from the ledger', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=expenses');

    await user.click(
      await screen.findByRole('button', {
        name: 'Delete Pastéis & coffee in Belém',
      }),
    );
    const confirm = await screen.findByRole('dialog', { name: 'Delete this expense?' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete expense' }));

    expect(await screen.findByText('Expense deleted.')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Pastéis & coffee in Belém' }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: 'Welcome dinner at Time Out' }),
    ).toBeInTheDocument();
  });

  it('surfaces a stale-version conflict and reloads the latest expense on request', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=expenses');

    await user.click(
      await screen.findByRole('button', { name: 'Edit Tram 28 tickets' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' });
    const description = within(dialog).getByLabelText('Description');
    await user.clear(description);
    await user.type(description, 'Stale edit from this tab');

    // Another session updates the same expense while this dialog stays open.
    await act(async () => {
      await repository.updateExpense('e-lisbon-trams', 1, {
        description: 'Tram 28 tickets (fresh)',
        amountMinor: 1800,
        expenseDate: '2026-12-19',
        payerId: 'u-jordan',
        split: {
          method: 'exact',
          allocations: [
            { userId: 'u-alex', amountMinor: 450 },
            { userId: 'u-sam', amountMinor: 450 },
            { userId: 'u-jordan', amountMinor: 450 },
            { userId: 'u-priya', amountMinor: 450 },
          ],
        },
      });
    });

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'This expense changed since you opened it. Reload the latest version and try again.',
    );
    await user.click(within(alert).getByRole('button', { name: 'Reload latest' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      await screen.findByRole('heading', { name: 'Tram 28 tickets (fresh)' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Stale edit from this tab' }),
    ).not.toBeInTheDocument();
  });

  it('lets the counterparty confirm a pending payment and updates the history', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=balances');

    expect(screen.getByRole('heading', { name: 'Who owes whom' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Member balances' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Payment history' })).toBeInTheDocument();
    expect(screen.getByText('Pending confirmation')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm payment' }));

    expect(
      await screen.findByText('Payment confirmed. Balances are updated.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Confirm payment' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByText('Pending confirmation')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Confirmed')).toHaveLength(2));
  });

  it('records a pending payment that only the counterparty can confirm', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=balances');

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record a payment' });
    expect(within(dialog).getByLabelText('Who paid')).toHaveValue('u-alex');
    expect(within(dialog).getByLabelText('Who received')).toHaveValue('u-sam');
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '12.50');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(
      await screen.findByText('Payment recorded. Waiting for Sam Rivera to confirm.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const history = screen
      .getByRole('heading', { name: 'Payment history' })
      .closest('section');
    expect(history).not.toBeNull();
    const row = (await within(history as HTMLElement).findByText('€12.50')).closest('li');
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLElement).getByRole('button', { name: 'Cancel pending payment' }),
    ).toBeInTheDocument();
    expect(
      within(row as HTMLElement).queryByRole('button', { name: 'Confirm payment' }),
    ).not.toBeInTheDocument();
  });

  it('disables saving while offline and re-enables it after reconnecting', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=expenses');

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(
      await screen.findByText(/You are offline\. Changes are paused/),
    ).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Add expense' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Add an expense' });
    expect(
      within(dialog).getByText(
        'You are offline. Saving is disabled until the connection returns.',
      ),
    ).toBeInTheDocument();
    const saveButton = within(dialog).getByRole('button', { name: 'Add expense' });
    expect(saveButton).toBeDisabled();

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => expect(saveButton).toBeEnabled());
    expect(screen.queryByText(/You are offline\. Changes are paused/)).not.toBeInTheDocument();
  });

  it('lets the owner rename the group and manage single-use invite links from settings', async () => {
    const user = userEvent.setup();
    await openGroupAsAlex('/groups/g-lisbon?tab=settings');

    const nameInput = await screen.findByLabelText('Group name');
    expect(nameInput).toHaveValue('Lisbon Trip');
    await user.clear(nameInput);
    await user.type(nameInput, 'Lisbon & Porto');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    expect(await screen.findByText('Group name updated.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Lisbon & Porto' }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText(
        'No invitations yet. Create a link to bring a friend into this group.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New invite link' }));
    const inviteDialog = await screen.findByRole('dialog', { name: 'Invite someone' });
    expect(within(inviteDialog).getByLabelText('Link expires after')).toHaveValue('7');
    await user.click(
      within(inviteDialog).getByRole('button', { name: 'Create invite link' }),
    );

    const readyDialog = await screen.findByRole('dialog', {
      name: 'Your invite link is ready',
    });
    const linkInput = within(readyDialog).getByLabelText('Invitation link');
    expect((linkInput as HTMLInputElement).value).toMatch(/\/join\/[0-9a-f]{64}$/);
    await user.click(within(readyDialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    expect(await screen.findByText(/Used 0\/1/)).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revoke invitation' }));

    expect(
      await screen.findByText('Invitation revoked. The link no longer works.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Revoke invitation' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('Revoked')).toBeInTheDocument();
  });

  it('hides owner-only rename controls from regular members', async () => {
    renderApp(['/groups/g-lisbon?tab=settings'], { asUserId: 'u-sam' });

    expect(
      await screen.findByRole('heading', { name: 'Lisbon Trip' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        /Only the group owner \(Alex Morgan\) can rename this group\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Group name')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'New invite link' }),
    ).toBeInTheDocument();
  });
});
