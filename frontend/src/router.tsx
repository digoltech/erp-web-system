import { createBrowserRouter } from 'react-router'

import { AccoutReadypage } from '@/auth/AccoutReadypage'
import { CreateAccountPage } from '@/auth/CreateAccountPage'
import { EnterCodePage } from '@/auth/EnterCodePage'
import { ForgotPasswordpage } from '@/auth/ForgotPasswordpage'
import { LoginPage } from '@/auth/LoginPage'
import { Setnewpass } from '@/auth/Setnewpass'
import AddmanyBills from '@/Bills/AddmanyBills'
import BillDetails from '@/Bills/BillDetails'
import BillsList from '@/Bills/BillsList'
import Newbill1Customer from '@/Bills/Newbill1_Customer'
import Newbill2Items from '@/Bills/Newbill2_Items'
import Newbill3Payment from '@/Bills/Newbill3_Payment'
import PrintableBill from '@/Bills/PrintableBill'
import { ManagerDashboard } from '@/Dashboards/ManagerDashboard'
import { NotificationsPage } from '@/Dashboards/NotificationsPage'
import { OwnerDashboard } from '@/Dashboards/OwnerDashboard'
import { StaffDashboard } from '@/Dashboards/StaffDashboard'
import { QuickActionPage } from '@/Dashboards/quickActionpage'
import { SearchEverythingPage } from '@/Dashboards/SearchEverythingPage'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { RoleDashboard } from '@/layouts/RoleDashboard'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AddEditPhonePage } from '@/stock-accessories/AddEditPhonePage'
import { PhoneDetailsPage } from '@/stock-accessories/PhoneDetailsPage'
import { StockPage } from '@/stock-accessories/StockPage'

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
      { index: true, element: <HomePage /> },
      {
        path: '/dashboard/manager',
        element: (
          <RoleDashboard role="STORE_MANAGER">
            <ManagerDashboard />
          </RoleDashboard>
        ),
      },
      {
        path: '/dashboard/owner',
        element: (
          <RoleDashboard role="ADMIN">
            <OwnerDashboard />
          </RoleDashboard>
        ),
      },
      {
        path: '/dashboard/staff',
        element: (
          <RoleDashboard role="EMPLOYEE">
            <StaffDashboard />
          </RoleDashboard>
        ),
      },
      {
        path: '/stock',
        element: (
          <RoleDashboard roles={['ADMIN', 'STORE_MANAGER', 'EMPLOYEE']}>
            <StockPage />
          </RoleDashboard>
        ),
      },
      {
        path: '/stock/add',
        element: (
          <RoleDashboard roles={['ADMIN', 'STORE_MANAGER', 'EMPLOYEE']}>
            <AddEditPhonePage />
          </RoleDashboard>
        ),
      },
      {
        path: '/stock/:id',
        element: (
          <RoleDashboard roles={['ADMIN', 'STORE_MANAGER', 'EMPLOYEE']}>
            <PhoneDetailsPage />
          </RoleDashboard>
        ),
      },
      {
        path: '/stock/:id/edit',
        element: (
          <RoleDashboard roles={['ADMIN', 'STORE_MANAGER', 'EMPLOYEE']}>
            <AddEditPhonePage />
          </RoleDashboard>
        ),
      },
      { path: '/quick-actions', element: <QuickActionPage /> },
      { path: '/search', element: <SearchEverythingPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
      { path: '/bills', element: <BillsList /> },
      { path: '/bills/bulk', element: <AddmanyBills /> },
      { path: '/bills/:id', element: <BillDetails /> },
      { path: '/sales', element: <BillsList /> },
      { path: '/sales/bulk', element: <AddmanyBills /> },
      { path: '/sales/new', element: <Newbill1Customer /> },
      { path: '/sales/items', element: <Newbill2Items /> },
      { path: '/sales/payment', element: <Newbill3Payment /> },
      { path: '/sales/:id', element: <BillDetails /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/sales/:id/print', element: <PrintableBill /> },
      { path: '/bills/:id/print', element: <PrintableBill /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
