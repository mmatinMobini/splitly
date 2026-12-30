import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { repository } from '../../data';
import { INVITE_INVALID_MESSAGE } from '../../data/errors';
import { renderApp } from '../../test/renderApp';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('authentication and invitation flows', () => {
  it('redirects to sign in, fills demo credentials, and returns to the requested page', async () => {
    const user = userEvent.setup();
    renderApp(['/groups']);

    expect(
      await screen.findByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Explore with a demo account' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Use demo account for Alex Morgan' }),
    );
    expect(screen.getByLabelText('Email')).toHaveValue('alex@splitly.demo');
    expect(screen.getByLabelText('Password')).toHaveValue('splitly123');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('heading', { name: 'Your groups' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Lisbon Trip/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Apartment 4B/ })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Priya's Birthday Dinner/ }),
    ).toBeInTheDocument();
  });

  it('shows a form error for incorrect credentials', async () => {
    const user = userEvent.setup();
    renderApp(['/login']);

    await screen.findByRole('heading', { name: 'Sign in to settle up' });
    await user.type(screen.getByLabelText('Email'), 'alex@splitly.demo');
    await user.type(screen.getByLabelText('Password'), 'not-the-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeInTheDocument();
  });

  it('accepts a single-use invitation link after signing in as the invited user', async () => {
    const user = userEvent.setup();

    // Alex creates the invitation, then signs out; the link is opened signed out.
    await repository.signIn('alex@splitly.demo', 'splitly123');
    const created = await repository.createInvitation('g-lisbon', 7);
    await repository.signOut();

    renderApp([`/join/${created.token}`]);

    expect(
      await screen.findByRole('heading', { name: 'Sign in to settle up' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Sign in or create an account to accept your group invitation.'),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), 'mia@splitly.demo');
    await user.type(screen.getByLabelText('Password'), 'splitly123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    // Sign-in returns to /join/:token, which redeems the link and opens the group.
    expect(
      await screen.findByRole('heading', { name: 'Lisbon Trip' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('You joined the group.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Members' }));
    expect(
      await screen.findByText(/5 people share this group\./),
    ).toBeInTheDocument();
    const membersSection = screen
      .getByRole('heading', { name: 'Members' })
      .closest('section');
    expect(membersSection).not.toBeNull();
    expect(within(membersSection as HTMLElement).getByText('Mia Chen')).toBeInTheDocument();
    expect(
      within(membersSection as HTMLElement).getByText(/Member #\s*5/),
    ).toBeInTheDocument();
  });

  it('explains why an invalid invitation cannot be used', async () => {
    renderApp(['/join/not-a-real-token'], { asUserId: 'u-alex' });

    expect(await screen.findByText("This invitation can't be used")).toBeInTheDocument();
    expect(screen.getByText(INVITE_INVALID_MESSAGE)).toBeInTheDocument();
  });
});
