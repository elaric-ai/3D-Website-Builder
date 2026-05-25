/**
 * Custom Domain Manager Component
 * Allows users to add, verify, and manage custom domains for their deployments
 */

import { useState, useEffect } from 'react';
import { addToast } from '~/lib/stores/toast';

interface DomainRecord {
  type: string;
  name: string;
  value: string;
}

interface CustomDomain {
  id: string;
  domain_name: string;
  status: string;
  verified: boolean;
  misconfigured: boolean;
  dns_records: DomainRecord[];
  verification_record?: DomainRecord;
  created_at: string;
}

interface CustomDomainManagerProps {
  deploymentId: string;
  vercelProjectId: string;
  platform: string;
  projectName?: string;
}

export function CustomDomainManager({ deploymentId, vercelProjectId, platform, projectName }: CustomDomainManagerProps) {
  const [domains, setDomains] = useState<CustomDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [domainInput, setDomainInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<CustomDomain | null>(null);
  const [refreshing, setRefreshing] = useState<string | null>(null);

  // Only show for Vercel deployments (Render deployments don't support custom domains yet)
  // if (platform !== 'vercel') {
  //   return null;
  // }

  useEffect(() => {
    fetchDomains();
  }, [deploymentId, projectName]);

  const fetchDomains = async () => {
    try {
      setLoading(true);
      
      // Use projectName if available, otherwise use deploymentId
      const queryParam = projectName 
        ? `projectName=${projectName}`
        : `deploymentId=${deploymentId}`;
      
      const response = await fetch(`/api/domains/list?${queryParam}`);
      const data: any = await response.json();
      
      console.log('[CUSTOM-DOMAIN] Fetched domains:', data);
      
      if (data.success) {
        setDomains(data.domains);
      } else if (response.status === 503) {
        // Schema cache not ready
        setError(data.hint || 'Database schema is loading. Please try again in a moment.');
        console.error('[CUSTOM-DOMAIN] Schema cache issue:', data);
      } else {
        setError(data.error || 'Failed to fetch domains');
      }
    } catch (err) {
      console.error('[CUSTOM-DOMAIN] Failed to fetch domains:', err);
      setError('Failed to fetch domains. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddDomain = async () => {
    if (!domainInput.trim()) {
      setError('Please enter a domain name');
      return;
    }

    // Basic domain validation
    const domainRegex = /^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/i;
    if (!domainRegex.test(domainInput)) {
      setError('Invalid domain format. Example: example.com or www.example.com');
      return;
    }

    setAdding(true);
    setError(null);

    try {
      const response = await fetch('/api/domains/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deploymentId,
          domainName: domainInput.toLowerCase().trim(),
          vercelProjectId,
        }),
      });

      const data: any = await response.json();

      if (!data.success) {
        if (response.status === 503) {
          // Schema cache not ready
          setError(data.hint || 'Database schema is loading. Please try again in a moment.');
        } else {
          setError(data.error || 'Failed to add domain');
        }
        return;
      }

      // Refresh domains list
      await fetchDomains();
      
      // Reset form
      setDomainInput('');
      setShowAddForm(false);

      // Show success toast
      addToast(`✅ Domain ${domainInput} added successfully!`, 'success', 3000);

      // Show DNS instructions if not verified
      if (!data.domain.verified) {
        const addedDomain = domains.find(d => d.domain_name === data.domain.domainName);
        if (addedDomain) {
          setSelectedDomain(addedDomain);
        }
      }
    } catch (err) {
      console.error('[CUSTOM-DOMAIN] Error adding domain:', err);
      setError('Failed to add domain. Please try again.');
    } finally {
      setAdding(false);
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    setVerifying(domainId);
    setError(null);

    try {
      const response = await fetch('/api/domains/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domainId }),
      });

      const data: any = await response.json();

      if (!data.success) {
        setError(data.error || 'Verification failed');
        return;
      }

      // Refresh domains list
      await fetchDomains();

      if (data.domain.verified) {
        addToast('✅ Domain verified successfully!', 'success', 3000);
        setSelectedDomain(null);
      } else {
        addToast('⏳ Domain not verified yet. Please check your DNS settings and try again in a few minutes.', 'warning', 4000);
      }
    } catch (err) {
      console.error('[CUSTOM-DOMAIN] Error verifying domain:', err);
      setError('Failed to verify domain. Please try again.');
    } finally {
      setVerifying(null);
    }
  };

  const handleRemoveDomain = async (domainId: string, domainName: string) => {
    if (!confirm(`Are you sure you want to remove ${domainName}?`)) {
      return;
    }

    try {
      const response = await fetch('/api/domains/remove', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domainId }),
      });

      const data: any = await response.json();

      if (data.success) {
        await fetchDomains();
        if (selectedDomain?.id === domainId) {
          setSelectedDomain(null);
        }
      } else {
        setError(data.error || 'Failed to remove domain');
      }
    } catch (err) {
      console.error('[CUSTOM-DOMAIN] Error removing domain:', err);
      setError('Failed to remove domain. Please try again.');
    }
  };

  const handleRefreshStatus = async (domainId: string) => {
    setRefreshing(domainId);
    setError(null);

    try {
      const response = await fetch('/api/domains/refresh-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domainId }),
      });

      const data: any = await response.json();

      if (!data.success) {
        if (response.status === 503) {
          setError(data.hint || 'Database schema is loading. Please try again in a moment.');
        } else {
          setError(data.error || 'Failed to refresh status');
        }
        return;
      }

      // Refresh domains list
      await fetchDomains();

      if (data.domain.verified) {
        addToast('✅ Domain is now verified!', 'success', 3000);
      } else if (data.domain.misconfigured) {
        addToast('⚠️ Domain configuration is invalid. Please check your DNS records in Vercel and your registrar.', 'error', 4000);
      } else {
        addToast('⏳ Domain is still pending verification. Please check your DNS records and try again in a few minutes.', 'warning', 4000);
      }
    } catch (err) {
      console.error('[CUSTOM-DOMAIN] Error refreshing status:', err);
      setError('Failed to refresh status. Please try again.');
    } finally {
      setRefreshing(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addToast('✅ Copied to clipboard!', 'success', 2000);
  };

  return (
    <div className="bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-bolt-elements-borderColor flex items-center justify-between">
        <h3 className="text-lg font-semibold text-bolt-elements-textPrimary flex items-center gap-2">
          <div className="i-ph:globe-duotone text-blue-500" />
          Custom Domains
        </h3>
        {!showAddForm && (
          <button
            onClick={() => setShowAddForm(true)}
            className="px-3 py-1.5 text-white rounded-md transition-colors text-sm font-medium flex items-center gap-2 hover:bg-blue-700 bg-blue-600"
          >
            <div className="i-ph:plus" />
            Add Domain
          </button>
        )}
      </div>

      {/* Add Domain Form */}
      {showAddForm && (
        <div className="p-4 border-b border-bolt-elements-borderColor bg-bolt-elements-background-depth-3">
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-bolt-elements-textPrimary mb-2">
                Domain Name
              </label>
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="example.com or www.example.com"
                className="w-full px-3 py-2 bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded-md text-bolt-elements-textPrimary focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={adding}
              />
              <p className="mt-1 text-xs text-bolt-elements-textSecondary">
                Enter your custom domain (must be purchased from a domain registrar like GoDaddy, Namecheap, etc.)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleAddDomain}
                disabled={adding}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
              >
                {adding ? 'Adding...' : 'Add Domain'}
              </button>
              <button
                onClick={() => {
                  setShowAddForm(false);
                  setDomainInput('');
                  setError(null);
                }}
                disabled={adding}
                className="px-4 py-2 bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary rounded-md hover:bg-bolt-elements-background-depth-4 transition-colors text-sm font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-red-500/10 border-b border-red-500/30 text-red-500 flex items-start gap-2">
          <div className="i-ph:warning-circle text-lg flex-shrink-0 mt-0.5" />
          <div className="text-sm">{error}</div>
        </div>
      )}

      {/* Domains List */}
      <div className="p-4">
        {loading ? (
          <div className="text-center py-8 text-bolt-elements-textSecondary">
            <div className="i-ph:circle-notch animate-spin text-2xl mb-2" />
            <div className="text-sm">Loading domains...</div>
          </div>
        ) : domains.length === 0 ? (
          <div className="text-center py-8 text-bolt-elements-textSecondary">
            <div className="i-ph:globe text-3xl mb-2" />
            <div className="font-medium mb-1">No Custom Domains</div>
            <div className="text-sm">Add a custom domain to use your own domain name</div>
          </div>
        ) : (
          <div className="space-y-3">
            {domains.map((domain) => (
              <div
                key={domain.id}
                className="p-4 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-lg"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <a
                        href={`https://${domain.domain_name}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-blue-600 hover:text-blue-700 hover:underline truncate flex items-center gap-1"
                        title={`Visit ${domain.domain_name}`}
                      >
                        {domain.domain_name}
                        <div className="i-ph:arrow-up-right text-sm flex-shrink-0" />
                      </a>
                      <span
                        className={`px-2 py-0.5 text-xs rounded-full flex-shrink-0 ${
                          domain.verified
                            ? 'bg-green-500/20 text-green-500'
                            : domain.status === 'failed'
                            ? 'bg-red-500/20 text-red-500'
                            : 'bg-yellow-500/20 text-yellow-500'
                        }`}
                      >
                        {domain.verified ? 'Verified' : domain.status === 'failed' ? 'Failed' : 'Pending'}
                      </span>
                    </div>
                    {!domain.verified && (
                      <p className="text-sm text-bolt-elements-textSecondary mb-2">
                        Configure DNS records to verify your domain
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => setSelectedDomain(selectedDomain?.id === domain.id ? null : domain)}
                      className="px-3 py-1.5 bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary rounded-md hover:bg-bolt-elements-background-depth-4 transition-colors text-sm font-medium"
                    >
                      {selectedDomain?.id === domain.id ? 'Hide' : 'Details'}
                    </button>
                    <button
                      onClick={() => handleRefreshStatus(domain.id)}
                      disabled={refreshing === domain.id}
                      className="px-3 py-1.5 bg-amber-600 text-white rounded-md hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium flex items-center gap-1"
                      title="Check status from Vercel"
                    >
                      <div className={`i-ph:arrow-clockwise ${refreshing === domain.id ? 'animate-spin' : ''}`} />
                      {refreshing === domain.id ? 'Checking...' : 'Refresh'}
                    </button>
                    {!domain.verified && (
                      <button
                        onClick={() => handleVerifyDomain(domain.id)}
                        disabled={verifying === domain.id}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                      >
                        {verifying === domain.id ? 'Verifying...' : 'Verify'}
                      </button>
                    )}
                    <button
                      onClick={() => handleRemoveDomain(domain.id, domain.domain_name)}
                      className="p-1.5 bg-bolt-elements-background-depth-2 text-red-500 hover:bg-bolt-elements-background-depth-3 rounded transition-colors"
                      title="Remove domain"
                    >
                      <div className="i-ph:trash text-lg" />
                    </button>
                  </div>
                </div>

                {/* DNS Instructions */}
                {selectedDomain?.id === domain.id && (
                  <div className="mt-4 pt-4 border-t border-bolt-elements-borderColor">
                    <h5 className="font-semibold text-bolt-elements-textPrimary mb-3 flex items-center gap-2">
                      <div className="i-ph:info-duotone text-blue-500" />
                      DNS Configuration
                    </h5>
                    
                    {domain.verified ? (
                      <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg mb-4">
                        <div className="text-sm text-green-600">
                          <div className="font-semibold mb-1">✅ Domain Verified</div>
                          <div className="text-xs mb-2">Your domain is verified and working. Below are the DNS records that are configured:</div>
                          <div className="text-xs bg-green-500/20 p-2 rounded">
                            💡 If records don't match Vercel's dashboard, click "Refresh" to fetch the latest configuration.
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-bolt-elements-textSecondary mb-4">
                        Add these DNS records to your domain registrar (GoDaddy, Namecheap, etc.):
                      </p>
                    )}

                    {/* Verification Record */}
                    {domain.verification_record && (
                      <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                        <div className="text-sm font-semibold text-yellow-600 mb-3 flex items-center gap-2">
                          <div className="i-ph:warning-duotone" />
                          Verification Record (Required First)
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-yellow-500/30">
                                <th className="text-left py-2 px-3 text-yellow-700 font-semibold">Type</th>
                                <th className="text-left py-2 px-3 text-yellow-700 font-semibold">Name</th>
                                <th className="text-left py-2 px-3 text-yellow-700 font-semibold">Value</th>
                                <th className="text-left py-2 px-3 text-yellow-700 font-semibold">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td className="py-2 px-3 font-mono text-yellow-900">{domain.verification_record.type}</td>
                                <td className="py-2 px-3 font-mono text-yellow-900">{domain.verification_record.name}</td>
                                <td className="py-2 px-3 font-mono text-yellow-900 break-all">{domain.verification_record.value}</td>
                                <td className="py-2 px-3">
                                  <button
                                    onClick={() => copyToClipboard(domain.verification_record!.value)}
                                    className="px-2 py-1 bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded hover:bg-bolt-elements-background-depth-3 transition-colors flex items-center gap-1 text-xs"
                                    title="Copy value"
                                  >
                                    <div className="i-ph:copy" />
                                    Copy
                                  </button>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* DNS Records Table */}
                    <div className="mb-4 overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-bolt-elements-borderColor">
                            <th className="text-left py-2 px-3 text-bolt-elements-textSecondary font-semibold">Type</th>
                            <th className="text-left py-2 px-3 text-bolt-elements-textSecondary font-semibold">Name</th>
                            <th className="text-left py-2 px-3 text-bolt-elements-textSecondary font-semibold">Value</th>
                            <th className="text-left py-2 px-3 text-bolt-elements-textSecondary font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {domain.dns_records && domain.dns_records.length > 0 ? (
                            domain.dns_records.map((record, index) => (
                              <tr key={index} className="border-b border-bolt-elements-borderColor hover:bg-bolt-elements-background-depth-1">
                                <td className="py-2 px-3 font-mono text-bolt-elements-textPrimary font-semibold">{record.type}</td>
                                <td className="py-2 px-3 font-mono text-bolt-elements-textPrimary">{record.name}</td>
                                <td className="py-2 px-3 font-mono text-bolt-elements-textPrimary break-all text-xs">{record.value}</td>
                                <td className="py-2 px-3">
                                  <button
                                    onClick={() => copyToClipboard(record.value)}
                                    className="px-2 py-1 bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded hover:bg-bolt-elements-background-depth-3 transition-colors flex items-center gap-1 text-xs whitespace-nowrap"
                                    title="Copy value"
                                  >
                                    <div className="i-ph:copy" />
                                    Copy
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="py-4 px-3 text-center text-bolt-elements-textSecondary text-xs">
                                <div className="flex flex-col items-center gap-2">
                                  <div>No DNS records available yet.</div>
                                  <button
                                    onClick={() => handleRefreshStatus(domain.id)}
                                    disabled={refreshing === domain.id}
                                    className="px-3 py-1 bg-bolt-elements-background-depth-2 text-bolt-elements-textPrimary rounded hover:bg-bolt-elements-background-depth-3 disabled:opacity-50 text-xs"
                                  >
                                    {refreshing === domain.id ? 'Fetching...' : 'Fetch from Vercel'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-4 space-y-3">
                      {!domain.verified && (
                        <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                          <div className="text-sm text-blue-600">
                            <div className="font-semibold mb-1">📝 Instructions:</div>
                            <ol className="list-decimal list-inside space-y-1 text-xs">
                              <li>Log in to your domain registrar (GoDaddy, Namecheap, Cloudflare, etc.)</li>
                              <li>Find the DNS management or DNS settings page</li>
                              <li>Add the verification TXT record first (if shown above)</li>
                              <li>Add the A or CNAME records shown above</li>
                              <li><strong>Important:</strong> Also add a record for <code>www</code> subdomain with the same value</li>
                              <li>Wait 5-10 minutes for DNS propagation</li>
                              <li>Click "Verify" button to check configuration</li>
                            </ol>
                          </div>
                        </div>
                      )}
                      <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                        <div className="text-xs text-amber-700">
                          <div className="font-semibold mb-1">💡 Pro Tip:</div>
                          <p className="mb-2"><strong>You only need ONE type of record (A or CNAME), not both.</strong> Cloudflare won't allow both at the same hostname.</p>
                          <p className="mb-1">For best results, add records for both apex and www:</p>
                          <ul className="list-disc list-inside space-y-0.5">
                            <li><code>@</code> (apex) → Use the A or CNAME record shown above</li>
                            <li><code>www</code> → Use the same A or CNAME record</li>
                          </ul>
                          <p className="mt-1 text-xs">This makes both <code>example.com</code> and <code>www.example.com</code> work without redirects.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
