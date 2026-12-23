import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { logout } from '@/features/auth/auth-api';
import { useSession } from '@/features/auth/use-session';
import { SubscriptionBanner } from '@/features/subscription/SubscriptionBanner';
import { SubscriptionExpiredPage } from '@/features/subscription/SubscriptionExpiredPage';
import { useSubscription } from '@/features/subscription/subscription-api';
import { useBusiness } from '@/features/business/business-api';
import { t } from '@/shared/i18n';
import { cn } from '@/shared/lib/utils';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { navItems } from './navigation';

/** Panel shell. Mobile first: top bar + drawer; from md up, a fixed sidebar. */
export function PanelLayout() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const session = useSession();
  const subscription = useSubscription();
  const expired = subscription.data?.state === 'Expired';

  const handleLogout = async () => {
    await logout();
    navigate('/app/login', { replace: true });
  };

  return (
    <div className="flex h-full">
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/75 backdrop-blur-sm md:hidden"
          aria-hidden
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={cn(
          'bg-card bg-stripes fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r transition-transform duration-300 ease-out md:static md:w-64 md:translate-x-0 md:shadow-none',
          open ? 'translate-x-0 shadow-2xl shadow-black/80' : '-translate-x-full',
        )}
      >
        <div className="flex h-20 items-center justify-between border-b px-5">
          <Brand />
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={t.panel.closeMenu}
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 border-b border-transparent px-3 py-2.5 text-[0.8rem] font-medium tracking-[0.12em] uppercase transition-colors',
                  isActive ? 'text-primary border-border' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-4" strokeWidth={1.75} />
                  <span className="flex-1">{label}</span>
                  {isActive && <span aria-hidden className="bg-primary size-1.5 rotate-45" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-2">
          {session.status === 'authenticated' && (
            <div className="px-3 py-2">
              <p className="truncate text-sm font-medium">{session.user.fullName}</p>
              <p className="text-muted-foreground truncate text-xs">{session.user.email}</p>
            </div>
          )}
          <Button variant="ghost" className="w-full justify-start gap-3" onClick={handleLogout}>
            <LogOut className="size-4" />
            {t.auth.logout}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card flex h-16 items-center gap-2 border-b px-2 md:hidden">
          <Button variant="ghost" size="icon" aria-label={t.panel.openMenu} onClick={() => setOpen(true)}>
            <Menu />
          </Button>
          <Brand />
        </header>
        <main className="flex-1 overflow-y-auto p-5 md:px-12 md:py-10">
          {expired ? (
            <SubscriptionExpiredPage />
          ) : (
            <>
              <SubscriptionBanner />
              <Outlet />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** Business monogram + name; the product name goes below, small. */
function Brand() {
  const business = useBusiness();
  const name = business.data?.name ?? t.app.name;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark name={name} className="size-9 text-sm" />
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="font-display truncate text-lg font-semibold">{name}</span>
        {business.data && <span className="eyebrow text-muted-foreground text-[0.6rem]">{t.app.name}</span>}
      </div>
    </div>
  );
}
