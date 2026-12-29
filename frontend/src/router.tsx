import { createBrowserRouter } from 'react-router'

import { CreateAccountPage } from '@/auth/CreateAccountPage'
import { EnterCodePage } from '@/auth/EnterCodePage'
import { LoginPage } from '@/auth/LoginPage'
import { ManagerDashboard } from '@/Dashboards/ManagerDashboard'
import { OwnerDashboard } from '@/Dashboards/OwnerDashboard'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/create-account', element: <CreateAccountPage /> },
      { path: '/enter-code', element: <EnterCodePage /> },
    ],
  },
  {
    element: <DashboardLayout />,
    children: [
      { path: '/dashboard/manager', element: <ManagerDashboard /> },
      { path: '/dashboard/owner', element: <OwnerDashboard /> },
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
