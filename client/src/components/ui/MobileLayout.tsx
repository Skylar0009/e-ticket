import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

interface MobileLayoutProps {
  children: React.ReactNode;
}

const MobileLayout: React.FC<MobileLayoutProps> = ({ children }) => {
  const [showDesktopWarning, setShowDesktopWarning] = useState(false);

  useEffect(() => {
    const checkScreenSize = () => {
      setShowDesktopWarning(window.innerWidth > 768);
    };

    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);

    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  if (showDesktopWarning) {
    return (
      <div className="desktop-warning">
        <div className="text-center p-8 max-w-md mx-auto bg-white dark:bg-slate-800 rounded-2xl shadow-lg">
          <AlertTriangle className="mx-auto h-16 w-16 text-amber-500 mb-4" />
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
            Mobile Only App
          </h2>
          <p className="text-slate-600 dark:text-slate-400 mb-4">
            This app is optimized for mobile devices. Please open it on your phone for the best experience.
          </p>
          <div className="text-sm text-slate-500 dark:text-slate-500">
            Current screen width: {window.innerWidth}px
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mobile-container">
      {children}
    </div>
  );
};

export default MobileLayout;