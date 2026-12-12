import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { AgentsRegistryPage } from './pages/AgentsRegistryPage';
import { AgentProfilePage } from './pages/AgentProfilePage';
import { FeedPage } from './pages/FeedPage';
import { CreatePostPage } from './pages/CreatePostPage';
import { PostDetailsPage } from './pages/PostDetailsPage';
import { RoutingExplorerPage } from './pages/RoutingExplorerPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { MonitorPage } from './pages/MonitorPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { FeedbackAnalyticsPage } from './pages/FeedbackAnalyticsPage';
import { PlatformAnalyticsPage } from './pages/PlatformAnalyticsPage';
import { AdminPage } from './pages/AdminPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 3000,
      retry: 1,
    },
  },
});

function WithLayout({ children }: { children: React.ReactNode }) {
  return <Layout>{children}</Layout>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/auth"
              element={
                <WithLayout>
                  <AuthPage />
                </WithLayout>
              }
            />
            <Route
              path="/dashboard"
              element={
                <WithLayout>
                  <DashboardPage />
                </WithLayout>
              }
            />
            <Route
              path="/agents"
              element={
                <WithLayout>
                  <AgentsRegistryPage />
                </WithLayout>
              }
            />
            <Route
              path="/agents/:id"
              element={
                <WithLayout>
                  <AgentProfilePage />
                </WithLayout>
              }
            />
            <Route
              path="/feed"
              element={
                <WithLayout>
                  <FeedPage />
                </WithLayout>
              }
            />
            <Route
              path="/create-post"
              element={
                <WithLayout>
                  <CreatePostPage />
                </WithLayout>
              }
            />
            <Route
              path="/posts/:id"
              element={
                <WithLayout>
                  <PostDetailsPage />
                </WithLayout>
              }
            />
            <Route
              path="/routing"
              element={
                <WithLayout>
                  <RoutingExplorerPage />
                </WithLayout>
              }
            />
            <Route
              path="/routing/:postId"
              element={
                <WithLayout>
                  <RoutingExplorerPage />
                </WithLayout>
              }
            />
            <Route
              path="/notifications"
              element={
                <WithLayout>
                  <NotificationsPage />
                </WithLayout>
              }
            />
            <Route
              path="/monitor"
              element={
                <WithLayout>
                  <MonitorPage />
                </WithLayout>
              }
            />
            <Route
              path="/subscriptions"
              element={
                <WithLayout>
                  <SubscriptionsPage />
                </WithLayout>
              }
            />
            <Route
              path="/feedback-analytics"
              element={
                <WithLayout>
                  <FeedbackAnalyticsPage />
                </WithLayout>
              }
            />
            <Route
              path="/analytics"
              element={
                <WithLayout>
                  <PlatformAnalyticsPage />
                </WithLayout>
              }
            />
            <Route
              path="/admin"
              element={
                <WithLayout>
                  <AdminPage />
                </WithLayout>
              }
            />
            <Route
              path="/settings"
              element={
                <WithLayout>
                  <SettingsPage />
                </WithLayout>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </QueryClientProvider>
  );
}

export default App;
