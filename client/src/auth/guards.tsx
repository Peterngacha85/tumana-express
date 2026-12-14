import { Navigate, Outlet } from 'react-router';
import type { User } from '../lib/api';
import { useAuth } from './AuthContext';

/** Google accounts start without a phone number, and Google riders without a vehicle. */
export const needsDetails = (user: User) =>
  user.role !== 'admin' && (!user.phone || (user.role === 'rider' && !user.rider?.vehicleType));

/** The one screen a person should see first, given who they are and what is still missing. */
export function homeFor(user: User): string {
  if (needsDetails(user)) return '/complete-profile';
  if (user.role === 'admin') return '/admin';
  if (user.role === 'customer') return '/';
  return user.status === 'active' ? '/rider' : '/waiting';
}

export function SignedOutOnly() {
  const { user } = useAuth();
  return user ? <Navigate to={homeFor(user)} replace /> : <Outlet />;
}

export function SignedInOnly() {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

/** Lets someone in only if this is their home screen, and otherwise sends them there. */
export function HomeOnly({ path }: { path: string }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home = homeFor(user);
  return home === path ? <Outlet /> : <Navigate to={home} replace />;
}
