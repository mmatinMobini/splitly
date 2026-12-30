import type { ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { safeNextPath } from '../../lib/navigation';
import { PageLoader } from '../../components/ui/Feedback';

export function GuestOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));

  if (status === 'loading') {
    return <PageLoader label="Checking your session" />;
  }
  if (status === 'authenticated') {
    return <Navigate to={next} replace />;
  }
  return <>{children}</>;
}
