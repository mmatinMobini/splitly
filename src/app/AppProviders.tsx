import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from './queryClient';
import { ThemeProvider } from './ThemeProvider';
import { ToastProvider } from './ToastProvider';
import { OnlineProvider } from './OnlineProvider';
import { AuthProvider } from './AuthProvider';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <OnlineProvider>
            <AuthProvider>{children}</AuthProvider>
          </OnlineProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
