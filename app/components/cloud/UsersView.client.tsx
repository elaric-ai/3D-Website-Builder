import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { cloudStore, fetchUsers, createUser, deleteUser } from '~/lib/stores/cloud';

export function UsersView() {
  const { currentProject, users, isLoading } = useStore(cloudStore);
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (currentProject) fetchUsers(currentProject);
  }, [currentProject]);

  const handleCreate = async () => {
    if (!currentProject || !email || !password) return;
    try {
      await createUser(currentProject, email, password);
      setShowForm(false);
      setEmail('');
      setPassword('');
    } catch (err) {}
  };

  const handleDelete = async (userId: string) => {
    if (!currentProject || !confirm('Delete this user?')) return;
    try {
      await deleteUser(currentProject, userId);
    } catch (err) {}
  };

  return (
    <div className="p-6 w-full">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-bolt-elements-textPrimary">Users</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white rounded-md flex items-center gap-2"
        >
          <div className="i-ph:plus" />
          Create User
        </button>
      </div>

      {showForm && (
        <div className="mb-6 p-4 bg-bolt-elements-background-depth-3 rounded-lg border border-bolt-elements-borderColor">
          <h3 className="font-semibold text-bolt-elements-textPrimary mb-4">New User</h3>
          <div className="space-y-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full px-3 py-2 bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full px-3 py-2 bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary"
            />
            <div className="flex gap-2">
              <button onClick={handleCreate} disabled={isLoading} className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white rounded-md">
                Create
              </button>
              <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded-md">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor overflow-hidden">
        <table className="w-full">
          <thead className="bg-bolt-elements-background-depth-3">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium text-bolt-elements-textSecondary">Email</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-bolt-elements-textSecondary">Status</th>
              <th className="px-4 py-3 text-left text-sm font-medium text-bolt-elements-textSecondary">Created</th>
              <th className="px-4 py-3 text-right text-sm font-medium text-bolt-elements-textSecondary">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-bolt-elements-borderColor">
                <td className="px-4 py-3 text-bolt-elements-textPrimary">{user.email}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded text-xs ${user.emailConfirmed ? 'bg-green-500/20 text-green-500' : 'bg-yellow-500/20 text-yellow-500'}`}>
                    {user.emailConfirmed ? 'Confirmed' : 'Pending'}
                  </span>
                </td>
                <td className="px-4 py-3 text-bolt-elements-textSecondary text-sm">{new Date(user.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => handleDelete(user.id)} className="text-red-500 hover:text-red-400 bg-transparent">
                    <div className="i-ph:trash" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && (
          <div className="text-center py-8 text-bolt-elements-textSecondary">No users yet</div>
        )}
      </div>
    </div>
  );
}
