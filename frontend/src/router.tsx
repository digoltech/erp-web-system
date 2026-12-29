import { createBrowserRouter } from 'react-router'

import { AccoutReadypage } from '@/auth/AccoutReadypage'
import { CreateAccountPage } from '@/auth/CreateAccountPage'
import { EnterCodePage } from '@/auth/EnterCodePage'
import { ForgotPasswordpage } from '@/auth/ForgotPasswordpage'
import { LoginPage } from '@/auth/LoginPage'
import { Setnewpass } from '@/auth/Setnewpass'
import { ManagerDashboard } from '@/Dashboards/ManagerDashboard'
import { NotificationsPage } from '@/Dashboards/NotificationsPage'
import { OwnerDashboard } from '@/Dashboards/OwnerDashboard'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { QuickActionPage } from '@/Dashboards/quickActionpage'
import { SearchEverythingPage } from '@/Dashboards/SearchEverythingPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/create-account', element: <CreateAccountPage /> },
      { path: '/enter-code', element: <EnterCodePage /> },
      { path: '/account-ready', element: <AccoutReadypage /> },
      { path: '/forgot-password', element: <ForgotPasswordpage /> },
      { path: '/reset-password', element: <Setnewpass /> },
    ],
  },
  {
    element: <DashboardLayout />,
    children: [
      { path: '/dashboard/manager', element: <ManagerDashboard /> },
      { path: '/dashboard/owner', element: <OwnerDashboard /> },
      { path: '/quick-actions', element: <QuickActionPage /> },
      { path: '/search', element: <SearchEverythingPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
