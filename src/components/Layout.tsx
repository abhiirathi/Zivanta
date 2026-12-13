import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { emailToUsername } from '../lib/username'
import InstallApp, { isInstalled } from './InstallApp'
import {
  IconBox,
  IconChart,
  IconChevronLeft,
  IconChevronRight,
  IconGrid,
  IconHome,
  IconList,
  IconLogout,
  IconPlus,
  IconSettings,
  IconTag,
  IconUsers,
  IconX,
  Logo,
} from './icons'

/** Title for the phone top bar, and where its back arrow goes (detail pages only). */
function routeInfo(path: string): { title: string; back?: string } {
  if (path === '/') return { title: 'Today' }
  if (path === '/dashboard') return { title: 'Dashboard' }
  if (path === '/new') return { title: 'New OPD slip', back: '/' }
  if (path === '/visits') return { title: 'Visits' }
  if (path.startsWith('/visits/')) return { title: 'Visit', back: '/visits' }
  if (path === '/patients') return { title: 'Patients' }
  if (path.startsWith('/patients/')) return { title: 'Patient', back: '/patients' }
  if (path === '/services') return { title: 'Services & rates' }
  if (path === '/inventory') return { title: 'Inventory' }
  if (path === '/settings') return { title: 'Settings' }
  return { title: 'Zivanta' }
}

export default function Layout() {
  const { profile, isOwner, signOut } = useAuth()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const [more, setMore] = useState(false)
  const uname = profile?.full_name || emailToUsername(profile?.email)
  const initials = (uname || '?').split(/[\s@]/)[0].slice(0, 2).toUpperCase()
  const info = routeInfo(pathname)

  // close the menu on navigation, and start every page at the top
  useEffect(() => {
    setMore(false)
    window.scrollTo(0, 0)
  }, [pathname])

  const work = [
    { to: '/', label: 'Today', icon: <IconHome />, end: true },
    { to: '/new', label: 'New OPD slip', icon: <IconPlus /> },
    { to: '/visits', label: 'Visits', icon: <IconList /> },
    { to: '/patients', label: 'Patients', icon: <IconUsers /> },
  ]
  const manage = [
    { to: '/services', label: 'Services & rates', icon: <IconTag /> },
    { to: '/inventory', label: 'Inventory', icon: <IconBox /> },
  ]

  // phone tab bar: four destinations around a raised "new slip" button
  const tabs = isOwner
    ? [
        { to: '/dashboard', label: 'Stats', icon: <IconChart /> },
        { to: '/', label: 'Today', icon: <IconHome />, end: true },
      ]
    : [
        { to: '/', label: 'Today', icon: <IconHome />, end: true },
        { to: '/visits', label: 'Visits', icon: <IconList /> },
      ]
  const inTabs = (p: string) =>
    tabs.some((t) => (t.end ? p === t.to : p.startsWith(t.to))) || p === '/new' || p.startsWith('/patients')
  const moreActive = !inTabs(pathname)

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/" className="brand">
          <Logo />
          <div>
            <div className="brand-name">Zivanta</div>
            <div className="brand-sub">Dental · Derma</div>
          </div>
        </Link>
        {isOwner && (
          <NavLink to="/dashboard" className="nav-link">
            <IconChart /> Dashboard
          </NavLink>
        )}
        <div className="nav-label">Front desk</div>
        {work.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
            {n.icon} {n.label}
          </NavLink>
        ))}
        <div className="nav-label">Clinic</div>
        {manage.map((n) => (
          <NavLink key={n.to} to={n.to} className="nav-link">
            {n.icon} {n.label}
          </NavLink>
        ))}
        {isOwner && (
          <NavLink to="/settings" className="nav-link">
            <IconSettings /> Settings
          </NavLink>
        )}
        <div style={{ marginTop: 'auto', padding: '0 4px 10px' }}>
          <InstallApp className="btn btn-sm btn-block" label="Install app on this device" />
        </div>
        <div className="sidebar-foot" style={{ marginTop: 0 }}>
          <div className="avatar">{initials}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="small" style={{ fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{uname}</div>
            <div className="tiny faint">{isOwner ? 'Owner' : 'Front desk'}</div>
          </div>
          <button className="btn btn-ghost icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
            <IconLogout />
          </button>
        </div>
      </aside>

      {/* phone / tablet top bar */}
      <header className="topbar">
        {info.back ? (
          <button className="top-icon" onClick={() => (window.history.length > 1 ? nav(-1) : nav(info.back!))} aria-label="Back">
            <IconChevronLeft />
          </button>
        ) : (
          <Link to="/" className="top-logo" aria-label="Zivanta home">
            <Logo size={30} />
          </Link>
        )}
        <h1 className="top-title">{info.title}</h1>
        <button className="top-avatar" onClick={() => setMore(true)} aria-label="Menu">
          {initials}
        </button>
      </header>

      <main className="main">
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>

      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className="tab">
            {t.icon}
            <span>{t.label}</span>
          </NavLink>
        ))}
        <NavLink to="/new" className="tab tab-fab" aria-label="New OPD slip">
          <span className="fab">
            <IconPlus />
          </span>
          <span>New slip</span>
        </NavLink>
        <NavLink to="/patients" className="tab">
          <IconUsers />
          <span>Patients</span>
        </NavLink>
        <button type="button" className={`tab ${moreActive || more ? 'active' : ''}`} onClick={() => setMore(true)}>
          <IconGrid />
          <span>More</span>
        </button>
      </nav>

      {more && (
        <MoreSheet onClose={() => setMore(false)}>
          <div className="sheet-user">
            <div className="avatar" style={{ width: 44, height: 44, fontSize: 15 }}>{initials}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{uname}</div>
              <div className="small muted">{isOwner ? 'Owner' : 'Front desk'} · Zivanta Clinic</div>
            </div>
          </div>
          <div className="sheet-grid">
            {isOwner && <SheetLink to="/dashboard" icon={<IconChart />} label="Dashboard" />}
            <SheetLink to="/" icon={<IconHome />} label="Today" end />
            <SheetLink to="/visits" icon={<IconList />} label="Visits" />
            <SheetLink to="/patients" icon={<IconUsers />} label="Patients" />
            <SheetLink to="/services" icon={<IconTag />} label="Services" />
            <SheetLink to="/inventory" icon={<IconBox />} label="Inventory" />
            {isOwner && <SheetLink to="/settings" icon={<IconSettings />} label="Settings" />}
          </div>
          <div className="sheet-list">
            {!isInstalled() && (
              <Link to="/install" className="sheet-row">
                <span>Install the app on this phone</span>
                <IconChevronRight />
              </Link>
            )}
            <button type="button" className="sheet-row danger" onClick={signOut}>
              <span>Sign out</span>
              <IconLogout />
            </button>
          </div>
        </MoreSheet>
      )}
    </div>
  )
}

function SheetLink({ to, icon, label, end }: { to: string; icon: ReactNode; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className="sheet-tile">
      <span className="sheet-ico">{icon}</span>
      <span>{label}</span>
    </NavLink>
  )
}

function MoreSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="sheet-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Menu">
        <div className="sheet-handle" />
        <button className="btn btn-ghost icon-btn sheet-close" onClick={onClose} aria-label="Close menu">
          <IconX />
        </button>
        {children}
      </div>
    </div>
  )
}
