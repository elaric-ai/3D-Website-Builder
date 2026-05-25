import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { cloudStore, fetchBuckets, createBucket } from '~/lib/stores/cloud';

export function StorageView() {
  const { currentProject, buckets, isLoading } = useStore(cloudStore);
  const [showForm, setShowForm] = useState(false);
  const [bucketName, setBucketName] = useState('');
  const [isPublic, setIsPublic] = useState(false);

  useEffect(() => {
    if (currentProject) fetchBuckets(currentProject);
  }, [currentProject]);

  const handleCreate = async () => {
    if (!currentProject || !bucketName) return;
    try {
      await createBucket(currentProject, bucketName, isPublic);
      setShowForm(false);
      setBucketName('');
      setIsPublic(false);
    } catch (err) {}
  };

  return (
    <div className="p-6 w-full">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-bolt-elements-textPrimary">Storage Buckets</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white rounded-md flex items-center gap-2"
        >
          <div className="i-ph:plus" />
          Create Bucket
        </button>
      </div>

      {showForm && (
        <div className="mb-6 p-4 bg-bolt-elements-background-depth-3 rounded-lg border border-bolt-elements-borderColor">
          <h3 className="font-semibold text-bolt-elements-textPrimary mb-4">New Bucket</h3>
          <div className="space-y-3">
            <input
              type="text"
              value={bucketName}
              onChange={(e) => setBucketName(e.target.value)}
              placeholder="Bucket name"
              className="w-full px-3 py-2 bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary"
            />
            <label className="flex items-center gap-2 text-bolt-elements-textSecondary">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
              Public access
            </label>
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

      <div className="grid grid-cols-3 gap-4">
        {buckets.map((bucket) => (
          <div key={bucket.id} className="p-4 bg-bolt-elements-background-depth-2 rounded-lg border border-bolt-elements-borderColor">
            <div className="flex items-start justify-between mb-2">
              <div className="i-ph:folder text-2xl text-purple-500" />
              <span className={`px-2 py-1 rounded text-xs ${bucket.public ? 'bg-green-500/20 text-green-500' : 'bg-gray-500/20 text-gray-400'}`}>
                {bucket.public ? 'Public' : 'Private'}
              </span>
            </div>
            <h3 className="font-semibold text-bolt-elements-textPrimary mb-1">{bucket.name}</h3>
            <p className="text-xs text-bolt-elements-textSecondary">Created {new Date(bucket.createdAt).toLocaleDateString()}</p>
          </div>
        ))}
      </div>
      {buckets.length === 0 && (
        <div className="text-center py-12 text-bolt-elements-textSecondary">No storage buckets yet</div>
      )}
    </div>
  );
}
