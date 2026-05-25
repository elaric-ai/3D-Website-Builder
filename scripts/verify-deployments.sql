-- Deployment Verification Script
-- Run this to verify deployment system is working correctly

-- 1. Check if all required columns exist
SELECT 
  'Checking columns...' as step,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'deployments' 
AND column_name IN (
  'project_id', 
  'project_name', 
  'platform', 
  'vercel_project_name', 
  'vercel_deployment_id',
  'netlify_site_id',
  'netlify_deployment_id',
  'render_service_id',
  'deployment_type'
)
ORDER BY column_name;

-- 2. Check indexes
SELECT 
  'Checking indexes...' as step,
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'deployments'
ORDER BY indexname;

-- 3. Count deployments by platform
SELECT 
  'Deployment counts by platform...' as step,
  platform,
  COUNT(*) as count
FROM deployments
GROUP BY platform
ORDER BY count DESC;

-- 4. Count deployments by type
SELECT 
  'Deployment counts by type...' as step,
  deployment_type,
  COUNT(*) as count
FROM deployments
GROUP BY deployment_type
ORDER BY count DESC;

-- 5. Recent deployments (last 10)
SELECT 
  'Recent deployments...' as step,
  id,
  project_name,
  platform,
  deployment_type,
  status,
  url,
  deployed_at
FROM deployments
ORDER BY deployed_at DESC
LIMIT 10;

-- 6. Vercel deployments specifically
SELECT 
  'Vercel deployments...' as step,
  id,
  project_name,
  vercel_project_name,
  url,
  status,
  deployed_at
FROM deployments
WHERE platform = 'vercel'
ORDER BY deployed_at DESC
LIMIT 10;

-- 7. Deployments without project_id (Bolt projects)
SELECT 
  'Bolt project deployments...' as step,
  COUNT(*) as count,
  platform,
  deployment_type
FROM deployments
WHERE project_id IS NULL
GROUP BY platform, deployment_type;

-- 8. Check for missing required fields
SELECT 
  'Deployments with missing fields...' as step,
  id,
  project_name,
  platform,
  CASE 
    WHEN url IS NULL THEN 'Missing URL'
    WHEN platform IS NULL THEN 'Missing platform'
    WHEN project_name IS NULL THEN 'Missing project_name'
    ELSE 'OK'
  END as issue
FROM deployments
WHERE url IS NULL 
   OR platform IS NULL 
   OR project_name IS NULL;

-- 9. Check RLS policies
SELECT 
  'RLS policies...' as step,
  policyname,
  permissive,
  roles,
  cmd,
  qual
FROM pg_policies 
WHERE tablename = 'deployments';

-- 10. Deployment success rate (last 7 days)
SELECT 
  'Success rate (last 7 days)...' as step,
  platform,
  COUNT(*) as total,
  SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful,
  SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
  ROUND(100.0 * SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) / COUNT(*), 2) as success_rate_percent
FROM deployments
WHERE deployed_at > NOW() - INTERVAL '7 days'
GROUP BY platform
ORDER BY total DESC;

-- 11. Test the query used by the API
-- Replace 'YOUR_PROJECT_ID' and 'YOUR_USER_ID' with actual values
/*
SELECT 
  'API query test...' as step,
  *
FROM deployments
WHERE (project_id = 'YOUR_PROJECT_ID' OR project_name = 'YOUR_PROJECT_ID')
AND user_id = 'YOUR_USER_ID'
ORDER BY deployed_at DESC
LIMIT 50;
*/

-- Summary
SELECT 
  'Summary...' as step,
  COUNT(*) as total_deployments,
  COUNT(DISTINCT user_id) as unique_users,
  COUNT(DISTINCT project_name) as unique_projects,
  MIN(deployed_at) as first_deployment,
  MAX(deployed_at) as latest_deployment
FROM deployments;
