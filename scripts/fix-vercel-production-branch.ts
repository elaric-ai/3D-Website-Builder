/**
 * Script to fix Vercel production branch settings
 * Run this to ensure all Vercel projects have the correct production branch set
 */

const VERCEL_API_TOKEN = process.env.VERCEL_API_TOKEN;
const VERCEL_TEAM_ID = process.env.VERCEL_TEAM_ID;
const PROJECT_NAME = process.argv[2]; // Pass project name as argument

if (!VERCEL_API_TOKEN) {
  console.error('❌ VERCEL_API_TOKEN not set in environment');
  process.exit(1);
}

if (!PROJECT_NAME) {
  console.error('❌ Usage: node scripts/fix-vercel-production-branch.ts <project-name>');
  process.exit(1);
}

async function fixProductionBranch() {
  try {
    console.log(`\n🔧 Fixing production branch for project: ${PROJECT_NAME}\n`);

    const headers = {
      'Authorization': `Bearer ${VERCEL_API_TOKEN}`,
      'Content-Type': 'application/json',
    };

    // Get current project settings
    let getUrl = `https://api.vercel.com/v9/projects/${PROJECT_NAME}`;
    if (VERCEL_TEAM_ID) {
      getUrl += `?teamId=${VERCEL_TEAM_ID}`;
    }

    console.log('📡 Fetching current project settings...');
    const getResponse = await fetch(getUrl, {
      method: 'GET',
      headers,
    });

    if (!getResponse.ok) {
      const error = await getResponse.json();
      console.error('❌ Failed to fetch project:', error);
      process.exit(1);
    }

    const project = await getResponse.json();
    console.log('✅ Current settings:');
    console.log(`   - Production Branch: ${project.productionBranch || 'NOT SET'}`);
    console.log(`   - Git Repository: ${project.link?.repo || 'NOT CONNECTED'}`);
    console.log(`   - Auto Assign Custom Domains: ${project.autoAssignCustomDomains}`);

    // Update production branch to 'main'
    console.log('\n🔄 Updating production branch to "main"...');
    
    let updateUrl = `https://api.vercel.com/v9/projects/${PROJECT_NAME}`;
    if (VERCEL_TEAM_ID) {
      updateUrl += `?teamId=${VERCEL_TEAM_ID}`;
    }

    const updateResponse = await fetch(updateUrl, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        productionBranch: 'main',
        autoAssignCustomDomains: true,
      }),
    });

    if (!updateResponse.ok) {
      const error = await updateResponse.json();
      console.error('❌ Failed to update project:', error);
      process.exit(1);
    }

    console.log('✅ Production branch updated to "main"');
    
    // Get latest deployment from main branch
    console.log('\n📡 Fetching deployments...');
    let deploymentsUrl = `https://api.vercel.com/v6/deployments?projectId=${project.id}&limit=10`;
    if (VERCEL_TEAM_ID) {
      deploymentsUrl += `&teamId=${VERCEL_TEAM_ID}`;
    }

    const deploymentsResponse = await fetch(deploymentsUrl, {
      method: 'GET',
      headers,
    });

    if (deploymentsResponse.ok) {
      const deploymentsData = await deploymentsResponse.json();
      const deployments = deploymentsData.deployments || [];
      
      console.log(`✅ Found ${deployments.length} recent deployments`);
      
      // Find the latest deployment from main branch that's ready
      const latestMainDeployment = deployments.find((d: any) => 
        d.meta?.githubCommitRef === 'main' && d.readyState === 'READY'
      );

      if (latestMainDeployment) {
        console.log(`\n🎯 Latest deployment from main branch: ${latestMainDeployment.id}`);
        console.log(`   - URL: ${latestMainDeployment.url}`);
        console.log(`   - Created: ${new Date(latestMainDeployment.created).toLocaleString()}`);
        
        // Promote to production by assigning the production alias
        console.log('\n🚀 Promoting to production...');
        let promoteUrl = `https://api.vercel.com/v2/deployments/${latestMainDeployment.id}/aliases`;
        if (VERCEL_TEAM_ID) {
          promoteUrl += `?teamId=${VERCEL_TEAM_ID}`;
        }

        const promoteResponse = await fetch(promoteUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            alias: `${PROJECT_NAME}.vercel.app`,
          }),
        });

        if (promoteResponse.ok) {
          console.log('✅ Deployment promoted to production!');
          console.log(`\n🎉 Done! Visit: https://${PROJECT_NAME}.vercel.app\n`);
        } else {
          const promoteError = await promoteResponse.json();
          console.error('❌ Failed to promote deployment:', promoteError);
        }
      } else {
        console.log('\n⚠️  No ready deployment from main branch found');
        console.log('   Push to main branch to trigger a new deployment');
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

fixProductionBranch();
