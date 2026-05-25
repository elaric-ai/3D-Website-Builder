# Database Scripts

This folder contains utility scripts for managing and analyzing your Supabase database.

## Prerequisites

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up environment variables:
   
   Create a `.env` file in the **root directory** (not in scripts folder) with:
   ```bash
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```

   ⚠️ **IMPORTANT**: 
   - Never commit the `.env` file to git
   - The service role key has full database access - keep it secure
   - Get these values from your Supabase project settings

## Available Scripts

### 1. Export Database Schema
Exports only the table structures (no data):
```bash
node scripts/export-schema.js
```
Output: `database-schema-export.sql`

### 2. Export Full Database
Exports all tables with data:
```bash
node scripts/export-database.js
```
Output: `database-export.sql`

⚠️ **Warning**: This may contain sensitive user data. Handle with care.

### 3. Analyze Database Size
Shows which tables are using the most space:
```bash
node scripts/analyze-database-size.js
```

### 4. Analyze Projects Columns
Detailed analysis of the projects table columns:
```bash
node scripts/analyze-projects-columns.js
```

### 5. Test Cloudinary Integration
Test your Cloudinary configuration:
```bash
node scripts/test-cloudinary.js
```

## Security Notes

- All scripts use environment variables for credentials
- Export files are automatically excluded from git (see `.gitignore`)
- Never share export files publicly - they may contain sensitive data
- Rotate your service role key if it's ever exposed

## Troubleshooting

**Error: Missing required environment variables**
- Make sure you created the `.env` file in the root directory
- Check that `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set correctly

**Error: Cannot find module**
- Run `npm install` from the root directory

**Permission denied**
- Check that your service role key is correct
- Verify your Supabase project is accessible
