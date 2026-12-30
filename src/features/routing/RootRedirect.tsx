import { Navigate } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { PageLoader } from '../../components/ui/Feedback';

/** `/` has no content of its own: send people to their groups, or to sign in. */
export function RootRedirect() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <PageLoader label="Opening Splitly" />;
  }

  return <Navigate to={status === 'authenticated' ? '/groups' : '/login'} replace />;
}
