import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { PageLoader } from '../../components/ui/Feedback';
import { buildLoginPath } from '../../lib/navigation';

/**
 * Gate for every signed-in screen. Unauthenticated visitors are sent to the login
 * page with a same-origin `next` so links such as `/join/:token` survive the trip.
 */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <PageLoader label="Checking your session" />;
  }

  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={buildLoginPath(next)} replace />;
  }

  return <Outlet />;
}
