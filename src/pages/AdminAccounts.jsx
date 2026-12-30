import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api, MIN_PASSWORD_LENGTH } from '../utils/adminApi';

const card = 'rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6';
const input = 'w-full mt-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-normal text-slate-900 dark:text-white';
const label = 'block text-xs font-semibold text-slate-700 dark:text-slate-300';
const button = 'px-5 py-2.5 rounded-xl bg-salama-teal hover:bg-salama-teal-hover text-white text-xs font-bold disabled:opacity-50';

const ROLES = {
  'Super Admin': 'Everything, including staff accounts and deleting entries',
  'Content Editor': 'Edit and publish content, but not delete entries',
  'Medical Reviewer': 'View only'
};
const EMPTY_USER = { name: '', email: '', department: '', role: 'Content Editor', password: '' };

function ChangePassword() {
  const { currentUser, addToast, handleApiError } = useApp();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(currentUser.email, current, next);
      setCurrent('');
      setNext('');
      addToast('Password changed. Your other devices are signed out.', 'success');
    } catch (error) {
      handleApiError(error);
    }
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className={card}>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Change your password</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className={label}>
          Current password
          <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
        </label>
        <label className={label}>
          New password (at least {MIN_PASSWORD_LENGTH} characters)
          <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} />
        </label>
      </div>
      <button type="submit" disabled={busy} className={button}>Change Password</button>
    </form>
  );
}

function StaffAccounts() {
  const { currentUser, addToast, handleApiError, showConfirm } = useApp();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY_USER);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listUsers().then((data) => setUsers(data.users)).catch(handleApiError);
  }, []);

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  const add = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api.addUser(form);
      setUsers(data.users);
      setForm(EMPTY_USER);
      addToast(`Account created for ${form.name}.`, 'success');
    } catch (error) {
      handleApiError(error);
    }
    setBusy(false);
  };

  const remove = (user) => showConfirm({
    title: `Remove ${user.name}?`,
    message: `${user.email} will be signed out and can no longer sign in.`,
    confirmText: 'Remove Account',
    type: 'danger',
    onConfirm: () => api.removeUser(user.id).then((data) => setUsers(data.users)).catch(handleApiError)
  });

  return (
    <div className={card}>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Staff accounts</h2>
      <ul className="space-y-3">
        {users.map((user) => (
          <li key={user.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-sm text-slate-900 dark:text-white">{user.name}</p>
              <p className="text-xs text-slate-500">{[user.email, user.role, user.department].filter(Boolean).join(' • ')}</p>
            </div>
            {user.id === currentUser.id
              ? <span className="text-xs font-bold text-emerald-600">You</span>
              : <button type="button" onClick={() => remove(user)} className="text-xs font-bold text-rose-600">Remove</button>}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="space-y-4 pt-6 border-t border-slate-100 dark:border-slate-800">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add an account</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className={label}>Name<input required maxLength={100} value={form.name} onChange={set('name')} className={input} /></label>
          <label className={label}>Email<input type="email" required value={form.email} onChange={set('email')} className={input} /></label>
          <label className={label}>Department<input maxLength={100} value={form.department} onChange={set('department')} className={input} /></label>
          <label className={label}>
            Role
            <select value={form.role} onChange={set('role')} className={input}>
              {Object.keys(ROLES).map((role) => <option key={role}>{role}</option>)}
            </select>
          </label>
          <label className={label}>
            First password (at least {MIN_PASSWORD_LENGTH} characters)
            <input type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" value={form.password} onChange={set('password')} className={input} />
          </label>
        </div>
        <p className="text-xs text-slate-500">{form.role}: {ROLES[form.role]}.</p>
        <button type="submit" disabled={busy} className={button}>Add Account</button>
      </form>
    </div>
  );
}

export default function AdminAccounts() {
  const { hasPermission } = useApp();
  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {hasPermission('manage_users') && <StaffAccounts />}
      <ChangePassword />
    </section>
  );
}
