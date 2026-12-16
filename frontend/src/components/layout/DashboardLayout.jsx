import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopNavbar from './TopNavbar';

export default function DashboardLayout() {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#EAEDED] dark:bg-[#0F141B] flex flex-col text-[#0F1111] dark:text-[#F3F4F6]">
      <Sidebar isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <TopNavbar onMenuToggle={() => setDrawerOpen((prev) => !prev)} />

      <main className="flex-1 px-3 py-4 sm:px-5 lg:px-6 w-full">
        <div key={location.pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
