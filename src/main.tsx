import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/manrope';
import './styles.css';
import { queryClient } from './lib/queryClient';
import { AuthProvider } from './lib/auth';
import { ToastProvider } from './lib/toast';
import { isConfigured } from './lib/supabase';
import { router } from './router';

function NotConfigured() {
  return (
    <div className="container page" style={{ paddingTop: 60 }}>
      <h1>Configuration manquante</h1>
      <p className="muted">Les variables VITE_SUPABASE_URL et VITE_SUPABASE_KEY ne sont pas définies.</p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isConfigured ? (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    ) : (
      <NotConfigured />
    )}
  </StrictMode>,
);
