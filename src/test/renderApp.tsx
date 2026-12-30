import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AppProviders } from '../app/AppProviders';
import { MOCK_SESSION_KEY } from '../data/mock/types';

/**
 * Renders the full application at a route. When `asUserId` is provided the mock
 * session is pre-seeded before mount, which is the same key `MockRepository`
 * writes after a successful sign-in.
 */
export function renderApp(
  initialEntries: string[] = ['/'],
  options: { asUserId?: string } = {},
) {
  if (options.asUserId) {
    window.localStorage.setItem(MOCK_SESSION_KEY, options.asUserId);
  }
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}
