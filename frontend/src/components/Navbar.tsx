import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        <Link to="/properties" className="brand">
          Sakan
        </Link>

        <div className="nav-links">
          <Link to="/properties">Properties</Link>

          {isAuthenticated && user ? (
            <>
              {user.role === "Tenant" && <Link to="/my-viewings">My Viewings</Link>}
              {user.role === "Landlord" && (
                <Link to="/landlord/properties">My Properties</Link>
              )}
              {user.role === "Admin" && (
                <>
                  <Link to="/admin/properties">Manage Properties</Link>
                  <Link to="/admin/users">Manage Users</Link>
                </>
              )}
              <Link to="/profile">My Profile</Link>


              {(user.role === "Tenant" || user.role === "Landlord") && (
                <>
                  <Link to="/applications">Applications</Link>
                  <Link to="/leases">Leases</Link>
                </>
              )}
              {user.role === "Admin" && <Link to="/admin/users">Manage Users</Link>}

              <span className={`role-badge role-${user.role.toLowerCase()}`}>
                {user.role}
              </span>
              <span className="nav-username">{user.fullName}</span>
              <button className="btn btn-outline" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};