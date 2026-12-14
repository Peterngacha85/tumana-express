import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { HomeOnly, SignedInOnly, SignedOutOnly } from './auth/guards';
import { Frame } from './components/Frame';
import { News } from './components/News';
import { OpenFromNotification } from './components/OpenFromNotification';
import { ChangePassword } from './screens/ChangePassword';
import { CompleteProfile } from './screens/CompleteProfile';
import { Admins } from './screens/admin/Admins';
import { AdminLayout } from './screens/admin/AdminLayout';
import { Customers } from './screens/admin/Customers';
import { Payments } from './screens/admin/Payments';
import { Reports } from './screens/admin/Reports';
import { Riders } from './screens/admin/Riders';
import { Trips as AdminTrips } from './screens/admin/Trips';
import { Settings } from './screens/admin/Settings';
import { CustomerHome } from './screens/customer/CustomerHome';
import { CustomerLayout } from './screens/customer/CustomerLayout';
import { Profile } from './screens/Profile';
import { Trips } from './screens/customer/Trips';
import { Login } from './screens/Login';
import { Earnings } from './screens/rider/Earnings';
import { RiderLayout } from './screens/rider/RiderLayout';
import { Signup } from './screens/Signup';
import { Waiting } from './screens/Waiting';

// These carry the map library, so they load on demand.
const NewOrder = lazy(() => import('./screens/customer/NewOrder').then((m) => ({ default: m.NewOrder })));
const Trip = lazy(() => import('./screens/customer/Trip').then((m) => ({ default: m.Trip })));
const Live = lazy(() => import('./screens/admin/Live').then((m) => ({ default: m.Live })));
const TripDetail = lazy(() => import('./screens/admin/TripDetail').then((m) => ({ default: m.TripDetail })));
const RiderHome = lazy(() => import('./screens/rider/RiderHome').then((m) => ({ default: m.RiderHome })));
const JobPage = lazy(() => import('./screens/rider/JobPage').then((m) => ({ default: m.JobPage })));

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <News />
        <OpenFromNotification />
        <Screens />
      </AuthProvider>
    </BrowserRouter>
  );
}

function Screens() {
  const { state, retry } = useAuth();
  if (state === 'loading') {
    return (
      <p className="sr-only" role="status">
        Loading
      </p>
    );
  }
  if (state === 'offline') {
    return (
      <Frame title="We cannot reach Tumana" intro="Check your internet connection, then try again.">
        <button type="button" className="button primary" onClick={retry}>
          Try again
        </button>
      </Frame>
    );
  }
  return (
    <Routes>
      <Route element={<SignedOutOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
      </Route>
      <Route element={<SignedInOnly />}>
        <Route path="/complete-profile" element={<CompleteProfile />} />
        <Route path="/change-password" element={<ChangePassword />} />
      </Route>
      <Route element={<HomeOnly path="/" />}>
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<CustomerHome />} />
          <Route path="/order" element={<NewOrder />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/trips/:id" element={<Trip />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>
      <Route element={<HomeOnly path="/rider" />}>
        <Route path="/rider" element={<RiderLayout />}>
          <Route index element={<RiderHome />} />
          <Route path="jobs/:id" element={<JobPage />} />
          <Route path="earnings" element={<Earnings />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>
      <Route element={<HomeOnly path="/admin" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/live" replace />} />
          <Route path="live" element={<Live />} />
          <Route path="trips" element={<AdminTrips />} />
          <Route path="trips/:id" element={<TripDetail />} />
          <Route path="riders" element={<Riders />} />
          <Route path="customers" element={<Customers />} />
          <Route path="payments" element={<Payments />} />
          <Route path="reports" element={<Reports />} />
          <Route path="admins" element={<Admins />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Route>
      <Route element={<HomeOnly path="/waiting" />}>
        <Route path="/waiting" element={<Waiting />} />
      </Route>
      {/* Also covers /auth/callback: by now AuthProvider has signed the person in. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
