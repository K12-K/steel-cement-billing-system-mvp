/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Sidebar } from './components/Sidebar';
import { Navbar } from './components/Navbar';

// Auth Pages
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';

// Application Pages
import { Dashboard } from './pages/Dashboard';
import { Products } from './pages/Products';
import { Customers } from './pages/Customers';
import { CustomerKhata } from './pages/CustomerKhata';
import { CreateBill } from './pages/CreateBill';
import { Bills } from './pages/Bills';
import { BillDetail } from './pages/BillDetail';
import { EditBill } from './pages/EditBill';
import { PendingPayments } from './pages/PendingPayments';
import { PaymentAudit } from './pages/PaymentAudit';
import { Rozmel } from './pages/Rozmel';
import { Settings } from './pages/Settings';

function AppContent() {
  const { user, loading, isAuthenticated } = useAuth();
  const { t } = useLanguage();

  // Navigation state
  const [currentPath, setCurrentPath] = useState<string>('dashboard');
  const [activeParamId, setActiveParamId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Auth flow states (for forgot -> reset password)
  const [authView, setAuthView] = useState<'login' | 'register' | 'forgot-password' | 'reset-password'>('login');
  const [resetEmail, setResetEmail] = useState<string>('');
  const [resetCode, setResetCode] = useState<string>('');

  const navigate = (path: string, id?: string) => {
    setCurrentPath(path);
    setActiveParamId(id || null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Loading spinner during session verification
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-3 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t('app.loading')}
        </p>
      </div>
    );
  }

  // Unauthenticated routes: Redirect to Login/Register/Password Reset
  if (!isAuthenticated) {
    if (authView === 'register') {
      return <Register onNavigate={(view) => setAuthView(view as any)} />;
    }
    if (authView === 'forgot-password') {
      return (
        <ForgotPassword
          onNavigate={(view) => setAuthView(view as any)}
          onCodeGenerated={(email, code) => {
            setResetEmail(email);
            if (code) setResetCode(code);
          }}
        />
      );
    }
    if (authView === 'reset-password') {
      return (
        <ResetPassword
          initialEmail={resetEmail}
          initialCode={resetCode}
          onNavigate={(view) => setAuthView(view as any)}
        />
      );
    }
    return <Login onNavigate={(view) => setAuthView(view as any)} />;
  }

  // Determine current page title
  const getPageTitle = () => {
    switch (currentPath) {
      case 'dashboard':
        return t('page.dashboard');
      case 'products':
        return t('page.products');
      case 'customers':
        return t('page.customers');
      case 'customer-khata':
        return t('page.customerKhata');
      case 'create-bill':
        return t('page.createBill');
      case 'bills':
        return t('page.bills');
      case 'bill-detail':
        return t('page.billDetail');
      case 'bill-edit':
        return t('page.billEdit');
      case 'pending-payments':
        return t('page.pendingPayments');
      case 'rozmel':
        return t('page.rozmel');
      case 'payment-audit':
        return t('page.paymentAudit');
      case 'settings':
        return t('page.settings');
      default:
        return t('app.portalName');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Responsive Sidebar */}
      <Sidebar
        currentPath={currentPath}
        onNavigate={navigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Wrapper with Sidebar Offset */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        <Navbar
          title={getPageTitle()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={navigate}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {currentPath === 'dashboard' && <Dashboard onNavigate={navigate} />}
          {currentPath === 'products' && <Products />}
          {currentPath === 'customers' && <Customers onNavigate={navigate} />}
          {currentPath === 'customer-khata' && activeParamId && (
            <CustomerKhata customerId={activeParamId} onNavigate={navigate} />
          )}
          {currentPath === 'create-bill' && (
            <CreateBill onNavigate={navigate} initialCustomerId={activeParamId} />
          )}
          {currentPath === 'bills' && <Bills onNavigate={navigate} />}
          {currentPath === 'bill-detail' && activeParamId && (
            <BillDetail billId={activeParamId} onNavigate={navigate} />
          )}
          {currentPath === 'bill-edit' && activeParamId && (
            <EditBill billId={activeParamId} onNavigate={navigate} />
          )}
          {currentPath === 'pending-payments' && <PendingPayments onNavigate={navigate} />}
          {currentPath === 'rozmel' && <Rozmel />}
          {currentPath === 'payment-audit' && <PaymentAudit />}
          {currentPath === 'settings' && <Settings />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}
