import { NavLink, Outlet, Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { emailToUsername } from '../lib/username'
import InstallApp from './InstallApp'
import { IconBox, IconChart, IconHome, IconList, IconLogout, IconPlus, IconSettings, IconTag, IconUsers, Logo } from './icons'

export default function Layout() {
  const { profile, isOwner, signOut } = useAuth()
  const uname = profile?.full_name || emailToUsername(profile?.email)
  const initials = (uname || '?').split(/[\s@]/)[0].slice(0, 2).toUpperCase()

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

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/" className="brand">
          <Logo />
          <div>
            <div className="brand-name">Zivanta</div>
            <div className="brand-sub">Dental · Derma · Hair</div>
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
            <div className="small" style={{ fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {uname}
            </div>
            <div className="tiny faint">{isOwner ? 'Owner' : 'Front desk'}</div>
          </div>
          <button className="btn btn-ghost icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
            <IconLogout />
          </button>
        </div>
      </aside>

      <header className="topbar">
        <Link to="/" className="brand" style={{ padding: 0 }}>
          <Logo size={30} />
          <div className="brand-name">Zivanta</div>
        </Link>
        <div className="row" style={{ gap: 4 }}>
          <InstallApp className="btn btn-sm" label="Install" />
          {isOwner && (
            <NavLink to="/settings" className="btn btn-ghost icon-btn" aria-label="Settings">
              <IconSettings />
            </NavLink>
          )}
          <button className="btn btn-ghost icon-btn" onClick={signOut} aria-label="Sign out">
            <IconLogout />
          </button>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Main">
        {isOwner && (
          <NavLink to="/dashboard" className="tab">
            <IconChart /> Stats
          </NavLink>
        )}
        <NavLink to="/" end className="tab">
          <IconHome /> Today
        </NavLink>
        <NavLink to="/new" className="tab">
          <IconPlus /> New slip
        </NavLink>
        <NavLink to="/patients" className="tab">
          <IconUsers /> Patients
        </NavLink>
        {!isOwner && (
          <NavLink to="/services" className="tab">
            <IconTag /> Services
          </NavLink>
        )}
        <NavLink to="/inventory" className="tab">
          <IconBox /> Stock
        </NavLink>
      </nav>
    </div>
  )
}
