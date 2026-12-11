import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usersApi } from "../api/users";
import { PasswordInput } from "../components/PasswordInput";
import type { UserListItem } from "../types/user";

export const AdminUsersPage: React.FC = () => {
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddAdmin, setShowAddAdmin] = useState(false);

  const [adminForm, setAdminForm] = useState({
    fName: "",
    lName: "",
    userName: "",
    email: "",
    password: "",
    phone: "",
  });

  const fetchUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await usersApi.getAllUsers({
        role: roleFilter || undefined,
        search: search || undefined,
      });
      setUsers(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await usersApi.createAdmin({
        ...adminForm,
        phone: adminForm.phone || undefined,
      });
      setAdminForm({ fName: "", lName: "", userName: "", email: "", password: "", phone: "" });
      setShowAddAdmin(false);
      fetchUsers();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to create admin.");
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2>User Management</h2>
          <p className="subtitle">View all Tenants, Landlords, and Admins</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddAdmin(!showAddAdmin)}>
          {showAddAdmin ? "Close" : "+ Add Admin"}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {showAddAdmin && (
        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>Create New Admin</h3>
          <form onSubmit={handleCreateAdmin} className="form">
            <div className="form-row">
              <input
                placeholder="First Name"
                required
                value={adminForm.fName}
                onChange={(e) => setAdminForm({ ...adminForm, fName: e.target.value })}
              />
              <input
                placeholder="Last Name"
                required
                value={adminForm.lName}
                onChange={(e) => setAdminForm({ ...adminForm, lName: e.target.value })}
              />
            </div>
            <div className="form-row">
              <input
                placeholder="Username"
                required
                value={adminForm.userName}
                onChange={(e) => setAdminForm({ ...adminForm, userName: e.target.value })}
              />
              <input
                type="email"
                placeholder="Email"
                required
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
              />
            </div>
            <div className="form-row">
              <PasswordInput
                placeholder="Password (min 6 chars)"
                required
                minLength={6}
                value={adminForm.password}
                onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
              />
              <input
                placeholder="Phone (optional)"
                value={adminForm.phone}
                onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Create Admin
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <input
            placeholder="Search by name, username, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchUsers()}
          />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All Roles</option>
            <option value="Tenant">Tenant</option>
            <option value="Landlord">Landlord</option>
            <option value="Admin">Admin</option>
          </select>
          <button className="btn btn-outline" onClick={fetchUsers}>
            Search
          </button>
        </div>

        {loading ? (
          <p>Loading users...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Rating</th>
                  <th>Profile</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.userId}>
                    <td>#{u.userId}</td>
                    <td>{u.fullName}</td>
                    <td>@{u.userName}</td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`role-badge role-${u.role.toLowerCase()}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      {u.avgRating !== null && u.avgRating !== undefined
                        ? `★ ${u.avgRating.toFixed(2)} (${u.reviewCount ?? 0})`
                        : "—"}
                    </td>
                    <td>
                      <Link to={`/users/${u.userId}`}>View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
