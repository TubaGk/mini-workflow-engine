import { useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import DefinitionsPage from './pages/DefinitionsPage'
import LoginPage from './pages/LoginPage'
import ManagerApprovalsPage from './pages/ManagerApprovalsPage'
import StartInstancePage from './pages/StartInstancePage'
import TaskInboxPage from './pages/TaskInboxPage'
import InstanceDetailPage from './pages/InstanceDetailPage'

const STORAGE_KEY = 'surec-motoru-user'

const DEFAULT_PAGE_BY_ROLE = {
  EMPLOYEE: 'start',
  MANAGER: 'start',
  HR: 'hrPool',
  CFO: 'approvals',
  ADMIN: 'definitions',
}

export default function App() {
  const [user, setUser] = useState(null)
  const [activePage, setActivePage] = useState('')
  const [selectedInstanceId, setSelectedInstanceId] = useState('')

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      try {
        const savedUser = JSON.parse(raw)
        setUser(savedUser)
        setActivePage(DEFAULT_PAGE_BY_ROLE[savedUser.role] || '')
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
    }
  }, [])

  function handleLoggedIn(loggedInUser) {
    setUser(loggedInUser)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedInUser))
    setActivePage(DEFAULT_PAGE_BY_ROLE[loggedInUser.role] || '')
  }

  function handleLogout() {
    setUser(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  function viewInstance(id) {
    setSelectedInstanceId(id)
    if (user.role === 'ADMIN') {
      setActivePage('instances')
    } else if (user.role === 'EMPLOYEE' || user.role === 'MANAGER') {
      setActivePage('myInstances')
    }
  }

  if (!user) {
    return <LoginPage onLoggedIn={handleLoggedIn} />
  }

  return (
    <div className="shell">
      <Sidebar user={user} active={activePage} onNavigate={setActivePage} onLogout={handleLogout} />
      <main className="shell__content">
        {activePage === 'definitions' && user.role === 'ADMIN' && <DefinitionsPage />}

        {activePage === 'start' && (user.role === 'EMPLOYEE' || user.role === 'MANAGER') && (
          <StartInstancePage user={user} onViewInstance={viewInstance} />
        )}

        {}
        {activePage === 'myInstances' && (user.role === 'EMPLOYEE' || user.role === 'MANAGER') && (
          <InstanceDetailPage
            instanceId={selectedInstanceId}
            onInstanceIdChange={setSelectedInstanceId}
            restrictToUsername={user.username}
          />
        )}

        {activePage === 'approvals' && user.role === 'MANAGER' && (
          <ManagerApprovalsPage
            user={user}
            role={`MANAGER:${user.department}`}
            title="Onay Bekleyen İşler"
            subtitle={`${user.department} departmanından gelen, onayını bekleyen talepler.`}
            onViewInstance={viewInstance}
          />
        )}

        {activePage === 'approvals' && user.role === 'CFO' && (
          <ManagerApprovalsPage
            user={user}
            role="CFO"
            title="Onay Bekleyen İşler"
            subtitle="CFO onayı bekleyen masraf talepleri."
            onViewInstance={viewInstance}
          />
        )}

        {activePage === 'hrPool' && user.role === 'HR' && (
          <TaskInboxPage onViewInstance={viewInstance} fixedUserId={user.username} fixedRole="HR" />
        )}

        {activePage === 'instances' && user.role === 'ADMIN' && (
          <InstanceDetailPage instanceId={selectedInstanceId} onInstanceIdChange={setSelectedInstanceId} />
        )}
      </main>
    </div>
  )
}