import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { signInAsDemo } from './helpers';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('groups, settings, and invitations', () => {
  test('creates a Toman group, generates a single-use invite link, and revokes it', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');

    await page.getByRole('button', { name: 'New group' }).click();
    const createDialog = page.getByRole('dialog', { name: 'Start a new group' });
    await expect(createDialog).toBeVisible();
    // Submitting an empty name is rejected client-side by the zod schema.
    await createDialog.getByRole('button', { name: 'Create group' }).click();
    await expect(createDialog.getByText('Give the group a name.')).toBeVisible();

    await createDialog.getByLabel('Group name').fill('Ski weekend');
    await createDialog.getByLabel('Currency').selectOption('TOMAN');
    await createDialog.getByRole('button', { name: 'Create group' }).click();

    await expect(page).toHaveURL(/\/groups\/g-[0-9a-f-]+\?tab=members$/);
    await expect(
      page.getByText('“Ski weekend” is ready. Invite your friends next.'),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ski weekend' })).toBeVisible();
    await expect(page.getByText('Toman · TOMAN')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible();
    await expect(
      page.getByText('It is just you so far. Invite a friend with a single-use link.'),
    ).toBeVisible();

    // Create a single-use invitation from the members tab.
    await page.getByRole('button', { name: 'Invite people' }).click();
    const inviteDialog = page.getByRole('dialog', { name: 'Invite someone' });
    await expect(inviteDialog).toBeVisible();
    await expect(inviteDialog.getByLabel('Link expires after')).toHaveValue('7');
    await inviteDialog.getByRole('button', { name: 'Create invite link' }).click();

    const readyDialog = page.getByRole('dialog', { name: 'Your invite link is ready' });
    await expect(readyDialog).toBeVisible();
    const linkInput = readyDialog.getByLabel('Invitation link');
    const link = await linkInput.inputValue();
    expect(link).toMatch(/^http:\/\/127\.0\.0\.1:4173\/join\/[0-9a-f]{64}$/);
    await expect(
      page.getByText(
        'Invitation link created. Copy it now — it will not be shown again.',
      ),
    ).toBeVisible();
    await readyDialog.getByRole('button', { name: 'Done' }).click();
    await expect(readyDialog).toBeHidden();

    // The Settings tab lists the invitation as active until it is revoked.
    await page.getByRole('navigation', { name: 'Group sections' }).getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Invitations' })).toBeVisible();
    const invitationRow = page.locator('li').filter({ hasText: 'Invitation · single use' });
    await expect(invitationRow).toHaveCount(1);
    await expect(invitationRow.getByText('Active', { exact: true })).toBeVisible();
    await invitationRow.getByRole('button', { name: 'Revoke invitation' }).click();

    await expect(page.getByText('Invitation revoked. The link no longer works.')).toBeVisible();
    await expect(invitationRow.getByText('Revoked', { exact: true })).toBeVisible();
    await expect(
      invitationRow.getByRole('button', { name: 'Revoke invitation' }),
    ).toHaveCount(0);

    // Opening the revoked link cannot add a member.
    await page.goto(new URL(link).pathname);
    await expect(page.getByText("This invitation can't be used")).toBeVisible();
    await expect(
      page.getByText(/This invitation is invalid or is no longer available/),
    ).toBeVisible();
  });

  test('lets the owner rename the group and keeps non-owners read-only', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon?tab=settings');

    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
    const nameInput = page.getByLabel('Group name');
    const saveButton = page.getByRole('button', { name: 'Save name' });
    await expect(nameInput).toHaveValue('Lisbon Trip');
    await expect(saveButton).toBeDisabled();

    await nameInput.fill('Lisbon & Sintra');
    await expect(saveButton).toBeEnabled();
    await saveButton.click();

    await expect(page.getByText('Group name updated.')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Lisbon & Sintra' }),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    // The new name is persisted and visible on the dashboard.
    await page.getByRole('link', { name: 'All groups' }).click();
    await expect(
      page.getByRole('link', { name: /Lisbon & Sintra/ }),
    ).toBeVisible();

    // Sam is a member, not the owner: the rename control is replaced by a notice.
    await page.getByRole('link', { name: 'Account' }).click();
    await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
    await signInAsDemo(page, 'Sam Rivera');
    await page.goto('/groups/g-lisbon?tab=settings');

    await expect(
      page.getByText('Only the group owner (Alex Morgan) can rename this group.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save name' })).toHaveCount(0);
    // Any active member can still invite people.
    await expect(page.getByRole('button', { name: 'New invite link' })).toBeVisible();
  });

  test('shows group tabs with copyable summary and a mobile bottom nav', async ({
    page,
  }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await signInAsDemo(page, 'Alex Morgan');

    // The shell renders either the desktop sidebar or the mobile bottom bar at lg.
    const primaryNav = page.getByRole('navigation', { name: 'Primary' });
    await expect(primaryNav).toBeVisible();
    await expect(primaryNav.getByRole('link', { name: 'Groups' })).toBeVisible();
    await expect(primaryNav.getByRole('link', { name: 'Account' })).toBeVisible();

    await page.getByRole('link', { name: /Lisbon Trip/ }).click();
    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
    await expect(page.getByText('Euro · EUR')).toBeVisible();
    await expect(page.getByText('You own this group')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Suggested settlements' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recent expenses' })).toBeVisible();

    const sections = page.getByRole('navigation', { name: 'Group sections' });
    for (const tab of ['Overview', 'Expenses', 'Balances', 'Members', 'Settings']) {
      await expect(sections.getByRole('button', { name: tab })).toBeVisible();
    }

    // Copy summary writes a plain-text summary to the clipboard.
    await page.getByRole('button', { name: 'Copy summary' }).click();
    // CopyButton falls back to execCommand when the async clipboard API is unavailable.
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('Lisbon Trip');
    expect(copied).toMatch(/EUR/);

    await sections.getByRole('button', { name: 'Expenses' }).click();
    await expect(page).toHaveURL(/tab=expenses$/);
    await expect(page.getByText('4 expenses in EUR')).toBeVisible();

    await sections.getByRole('button', { name: 'Balances' }).click();
    await expect(page).toHaveURL(/tab=balances$/);
    await expect(page.getByRole('heading', { name: 'Who owes whom' })).toBeVisible();
  });

  test('has no automatically detectable accessibility violations on core screens', async ({
    page,
  }) => {
    await signInAsDemo(page, 'Alex Morgan');

    const scan = async (label: string) => {
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      expect(results.violations, `${label}: ${JSON.stringify(results.violations, null, 2)}`).toEqual([]);
    };

    await scan('groups dashboard');
    await page.goto('/groups/g-lisbon');
    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
    await scan('group overview');

    for (const tab of ['expenses', 'balances', 'members', 'settings']) {
      await page.goto(`/groups/g-lisbon?tab=${tab}`);
      await expect(page.getByRole('navigation', { name: 'Group sections' })).toBeVisible();
      await scan(`group ${tab}`);
    }
  });

  test('dark theme passes the same accessibility checks on the group dashboard', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('splitly.theme', 'dark');
    });
    await signInAsDemo(page, 'Alex Morgan');
    await page.goto('/groups/g-lisbon');
    await expect(page.getByRole('heading', { name: 'Lisbon Trip' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    expect(
      results.violations,
      JSON.stringify(results.violations, null, 2),
    ).toEqual([]);
  });
});
