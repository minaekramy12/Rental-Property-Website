import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { usersApi } from "../api/users";
import { useAuth } from "../context/AuthContext";
import { PasswordInput } from "../components/PasswordInput";
import type { UserProfile } from "../types/user";
import { ApplyNowBanner } from "../components/ApplyNowBanner";

export const ProfilePage: React.FC = () => {
  const { id } = useParams();
  const { user, updateStoredUser } = useAuth();
  const isOwnProfile = !id || Number(id) === user?.userId;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editForm, setEditForm] = useState({
    fName: "",
    lName: "",
    userName: "",
    phone: "",
    dateOfBirth: "",
  });

  const [pwdForm, setPwdForm] = useState({
    currentPassword: "",
    newPassword: "",
  });

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      setError("");
      try {
        const data = isOwnProfile
          ? await usersApi.getMyProfile()
          : await usersApi.getUserById(Number(id));
        setProfile(data);
        setEditForm({
          fName: data.fName,
          lName: data.lName,
          userName: data.userName,
          phone: data.phone || "",
          dateOfBirth: data.dateOfBirth || "",
        });
      } catch (err: any) {
        setError(err?.response?.data?.message || "Failed to load profile.");
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [id, isOwnProfile]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const updated = await usersApi.updateMyProfile({
        fName: editForm.fName,
        lName: editForm.lName,
        userName: editForm.userName,
        phone: editForm.phone || null,
        dateOfBirth: editForm.dateOfBirth || null,
      });
      setProfile(updated);
      updateStoredUser({
        fName: updated.fName,
        lName: updated.lName,
        fullName: updated.fullName,
        userName: updated.userName,
        phone: updated.phone,
        dateOfBirth: updated.dateOfBirth,
      });
      setSuccess("Profile updated successfully.");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to update profile.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const res = await usersApi.changePassword(pwdForm);
      setSuccess(res.message);
      setPwdForm({ currentPassword: "", newPassword: "" });
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to change password.");
    }
  };

  if (loading) return <div className="page-container">Loading profile...</div>;
  if (!profile) return <div className="page-container">{error || "Profile not found."}</div>;

  return (
    <div className="page-container">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card profile-header">
        <div>
          <h2>{profile.fullName}</h2>
          <p className="subtitle">
            @{profile.userName} • {profile.email}
            {profile.age ? ` • ${profile.age} yrs` : ""}
          </p>
          <span className={`role-badge role-${profile.role.toLowerCase()}`}>
            {profile.role}
          </span>
        </div>

        {(profile.role === "Tenant" || profile.role === "Landlord") && (
          <div className="rating-box">
            <div className="rating-score">★ {profile.avgRating.toFixed(2)}</div>
            <div className="rating-count">
              {profile.reviewCount} {profile.reviewCount === 1 ? "review" : "reviews"}
            </div>
          </div>
        )}
      </div>

      {isOwnProfile && <ApplyNowBanner />}

      <div className="grid-two">
        {isOwnProfile && (
          <div className="card">
            <h3>Edit Profile</h3>
            <form onSubmit={handleUpdateProfile} className="form">
              <div className="form-row">
                <label>
                  First Name
                  <input
                    required
                    value={editForm.fName}
                    onChange={(e) => setEditForm({ ...editForm, fName: e.target.value })}
                  />
                </label>
                <label>
                  Last Name
                  <input
                    required
                    value={editForm.lName}
                    onChange={(e) => setEditForm({ ...editForm, lName: e.target.value })}
                  />
                </label>
              </div>
              <label>
                Username
                <input
                  required
                  value={editForm.userName}
                  onChange={(e) => setEditForm({ ...editForm, userName: e.target.value })}
                />
              </label>
              <div className="form-row">
                <label>
                  Phone
                  <input
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </label>
                <label>
                  Date of Birth
                  <input
                    type="date"
                    value={editForm.dateOfBirth}
                    onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                  />
                </label>
              </div>
              <button type="submit" className="btn btn-primary">
                Save Changes
              </button>
            </form>

            <hr className="divider" />

            <h3>Change Password</h3>
            <form onSubmit={handleChangePassword} className="form">
              <label>
                Current Password
                <PasswordInput
                  required
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                />
              </label>
              <label>
                New Password
                <PasswordInput
                  required
                  minLength={6}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                />
              </label>
              <button type="submit" className="btn btn-outline">
                Update Password
              </button>
            </form>
          </div>
        )}

        <div className="card">
          <h3>
            {profile.role === "Tenant"
              ? "Reviews from Landlords"
              : profile.role === "Landlord"
              ? "Reviews from Tenants"
              : "Account Details"}
          </h3>

          {profile.recentReviews.length === 0 ? (
            <p className="subtitle">No reviews received yet.</p>
          ) : (
            <div className="review-list">
              {profile.recentReviews.map((rev, idx) => (
                <div key={idx} className="review-item">
                  <div className="review-top">
                    <strong>{rev.reviewerName}</strong>
                    <span className="stars">{"★".repeat(rev.rate)}</span>
                  </div>
                  {rev.comment && <p>{rev.comment}</p>}
                  <small>{new Date(rev.createdAt).toLocaleDateString()}</small>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};