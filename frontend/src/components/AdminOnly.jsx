import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const AdminOnly = ({ children }) => {
  const { user } = useAuth()
  if (user?.rol !== 'ADMIN') {
    return <Navigate to="/ventas" replace />
  }
  return children
}

export default AdminOnly
