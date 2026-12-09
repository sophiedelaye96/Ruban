import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useAuth } from './lib/auth';
import { Spinner } from './components/ui';
import { AppLayout } from './components/AppLayout';
import { Landing } from './pages/Landing';
import { SignIn, SignUp, ForgotPassword, ResetPassword } from './pages/Auth';
import { Dashboard } from './pages/Dashboard';
import { JoinInvite } from './pages/JoinInvite';
import { RoomLayout } from './pages/room/RoomLayout';
import { RoomHome } from './pages/room/RoomHome';
import { MyList } from './pages/room/MyList';
import { MemberList } from './pages/room/MemberList';
import { GiftDetail } from './pages/room/GiftDetail';
import { RoomSettings } from './pages/room/RoomSettings';
import { Profile } from './pages/Profile';
import { MyReservations } from './pages/MyReservations';
import { NotFound } from './pages/NotFound';

function Root() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

function RequireAuth() {
  const { ready, session } = useAuth();
  const loc = useLocation();
  if (!ready) return <Spinner />;
  if (!session) return <Navigate to={`/connexion?suite=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <AppLayout />;
}

function Home() {
  const { ready, session } = useAuth();
  if (!ready) return <Spinner />;
  return session ? <AppLayout><Dashboard /></AppLayout> : <Landing />;
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/connexion', element: <SignIn /> },
      { path: '/inscription', element: <SignUp /> },
      { path: '/mot-de-passe-oublie', element: <ForgotPassword /> },
      { path: '/nouveau-mot-de-passe', element: <ResetPassword /> },
      { path: '/rejoindre/:code', element: <JoinInvite /> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/reservations', element: <MyReservations /> },
          { path: '/profil', element: <Profile /> },
          {
            path: '/salon/:roomId',
            element: <RoomLayout />,
            children: [
              { index: true, element: <RoomHome /> },
              { path: 'ma-liste', element: <MyList /> },
              { path: 'membre/:userId', element: <MemberList /> },
              { path: 'cadeau/:giftId', element: <GiftDetail /> },
              { path: 'reglages', element: <RoomSettings /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
