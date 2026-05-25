/**
 * Cloud Tools for AI Agent
 * These tools allow the AI to manage database, storage, and auth
 */

import { z } from 'zod';

/**
 * Tool: create_table
 * Creates a new database table in the project
 */
export const createTableTool = {
  description: 'Create a new database table with specified columns. CRITICAL: projectId must be the UUID returned from enable_cloud (e.g., "bb59b6e1-47d3-44ca-97c0-8efa82e99a11"), NOT the project name.',
  parameters: z.object({
    projectId: z.string().uuid().describe('The project UUID returned from enable_cloud. MUST be a valid UUID like "bb59b6e1-47d3-44ca-97c0-8efa82e99a11", NOT a name like "Calculator App".'),
    tableName: z.string().describe('Name of the table to create'),
    columns: z.array(
      z.object({
        name: z.string().describe('Column name'),
        type: z.string().describe('Column type (e.g., text, integer, boolean, timestamp, uuid, jsonb)'),
        nullable: z.boolean().optional().describe('Whether the column can be null'),
        default: z.string().optional().describe('Default value for the column'),
        primaryKey: z.boolean().optional().describe('Whether this is the primary key'),
      })
    ).describe('Array of column definitions'),
  }),
};

/**
 * Tool: run_sql
 * Executes a SQL query in the project database
 */
export const runSQLTool = {
  description: '🚨 STEP 2 FOR DATA OPERATIONS: Execute SQL after calling get_table_schema. For INSERT operations: (1) Call get_table_schema FIRST to see columns, (2) Then call this with INSERT using ONLY those columns. Also use for SELECT, UPDATE, DELETE queries.',
  parameters: z.object({
    projectId: z.string().uuid().describe('The project UUID (use the projectId returned from enable_cloud or enable_cloud_with_table)'),
    sql: z.string().describe('The SQL query to execute (e.g., INSERT INTO students (name, age) VALUES (\'John\', 20))'),
  }),
};

/**
 * Tool: create_storage_bucket
 * Creates a new storage bucket for file uploads
 */
export const createStorageBucketTool = {
  description: 'Create a new storage bucket for file uploads. Use when the user needs file storage.',
  parameters: z.object({
    projectId: z.string().describe('The project ID'),
    bucketName: z.string().describe('Name of the bucket to create'),
    isPublic: z.boolean().optional().describe('Whether the bucket should be publicly accessible'),
  }),
};

/**
 * Tool: create_auth_user
 * Creates a new authentication user
 */
export const createAuthUserTool = {
  description: 'Create a new user account with email and password authentication.',
  parameters: z.object({
    projectId: z.string().describe('The project ID'),
    email: z.string().email().describe('User email address'),
    password: z.string().min(6).describe('User password (minimum 6 characters)'),
    emailConfirm: z.boolean().optional().describe('Whether to auto-confirm the email'),
  }),
};

/**
 * Tool: list_tables
 * Lists all tables in the project database
 */
export const listTablesTool = {
  description: '⚠️ DISCOVERY ONLY: List all database tables. Use ONLY when user asks "what tables exist?" or "show me all tables". 🚫 NEVER use for data operations! For seeding/inserting data, use get_table_schema + run_sql instead.',
  parameters: z.object({
    projectId: z.string().describe('The project ID'),
  }),
};

/**
 * Tool: get_table_schema
 * Gets the column structure of a specific table
 */
export const getTableSchemaTool = {
  description: '🚨 STEP 1 FOR DATA OPERATIONS: Get column structure before ANY INSERT/UPDATE. When user says "seed data", "add data", "insert data" - call THIS tool FIRST to see what columns exist, THEN call run_sql. Returns: {columns: [{name, type, nullable, default}]}',
  parameters: z.object({
    projectId: z.string().describe('The project ID'),
    tableName: z.string().describe('Name of the table to inspect'),
  }),
};

/**
 * Tool: get_table_data
 * Retrieves data from a specific table
 */
export const getTableDataTool = {
  description: 'Get data from a specific table. Use to view table contents.',
  parameters: z.object({
    projectId: z.string().describe('The project ID'),
    tableName: z.string().describe('Name of the table'),
    limit: z.number().optional().describe('Maximum number of rows to return'),
  }),
};
export const enableCloudTool = {
  description: '🚫 VERY STRICT - ONLY FOR EXPLICIT INTERNAL DB SETUP: Enable cloud features for a project WITHOUT creating any tables. ONLY use this when user EXPLICITLY says "setup internal database" AND specifies no tables needed. 🚫 NEVER use if user mentions "my supabase", "external database", or provides their own credentials—those users do NOT want the platform database. 🚫 NEVER use for simple apps (calculators, counters, todos).',
  parameters: z.object({
    projectId: z.string().optional().describe('Optional project ID. If not provided, a new project will be created.'),
    projectName: z.string().describe('Name for the project'),
  }),
};

/**
 * Tool: enable_cloud_with_table
 * Enables cloud and creates a table in one operation
 */
export const enableCloudWithTableTool = {
  description: '🚨 CRITICAL - ONLY FOR "SETUP INTERNAL DATABASE": Enable cloud AND create first table. Use ONLY when: (1) User EXPLICITLY says "setup internal database" or "add platform database". 🚫 DO NOT use if user mentions "my supabase", "external database", or provides their own credentials. 🚫 DO NOT use for simple apps like calculators, counters, or todo lists unless explicitly asked to "setup internal database". 🚫 DO NOT assume intent from "add database" if they might mean their own external one—ask for clarification if unsure.',
  parameters: z.object({
    projectName: z.string().describe('Name for the project'),
    tableName: z.string().describe('Name of the table to create (use "app_data" as default if user doesn\'t specify)'),
    columns: z.array(
      z.object({
        name: z.string().describe('Column name'),
        type: z.string().describe('Column type (e.g., text, integer, boolean, timestamp, uuid, jsonb)'),
        nullable: z.boolean().optional().describe('Whether the column can be null'),
        default: z.string().optional().describe('Default value for the column (e.g., "now()" for timestamp, "uuid_generate_v4()" for uuid, "pending" for text, "0" for numbers)'),
        primaryKey: z.boolean().optional().describe('Whether this is the primary key'),
      })
    ).describe('Array of column definitions'),
  }),
};

/**
 * Tool: get_current_project
 * Gets the current project ID from conversation context
 */
export const getCurrentProjectTool = {
  description: 'Get the current project ID from the conversation context. Use this when you need to know which projectId to use for database operations.',
  parameters: z.object({}),
};

/**
 * Tool: clone_repo
 * Clones a GitHub repository into the project
 */
export const cloneRepoTool = {
  description: 'Clone a public GitHub repository into the project. Extracts files directly without wrapper folder. Only supports public repositories.',
  parameters: z.object({
    repoUrl: z.string().url().describe('Full GitHub repository URL (e.g., https://github.com/user/repo.git or https://github.com/user/repo)'),
    branch: z.string().optional().describe('Branch to clone (default: main)'),
  }),
};

/**
 * Tool: generate_image
 * Generates an image from a text prompt using AI
 */
export const generateImageTool = {
  description: 'Generate an image from a text description using Google Gemini 2.5 Flash Image. The image will be automatically uploaded to Cloudinary and saved to the user\'s assets. Returns the Cloudinary URL that can be used in code or displayed in chat.',
  parameters: z.object({
    prompt: z.string().describe('Detailed description of the image to generate (e.g., "A futuristic city skyline at sunset with flying cars")'),
  }),
};

/**
 * Tool: generate_video_frames
 * Generates a video from two keyframe images using AI
 */
export const generateVideoFramesTool = {
  description: 'Generate a transition video between two keyframe images using Google Veo 3.1 Lite. Requires two image URLs (start and end frames). The video will be automatically uploaded to Cloudinary and saved to the user\'s assets. Returns the Cloudinary URL.',
  parameters: z.object({
    startImageUrl: z.string().url().describe('URL of the start frame image'),
    endImageUrl: z.string().url().describe('URL of the end frame image'),
    prompt: z.string().describe('Description of the video transition (e.g., "smooth morphing transition")'),
    duration: z.number().optional().describe('Video duration in seconds (2-8, default: 4)'),
    resolution: z.string().optional().describe('Video resolution (default: "1280x720")'),
  }),
};

/**
 * Tool: extract_video_frames
 * Extracts frames from a generated video for scroll-driven animations
 */
export const extractVideoFramesTool = {
  description: 'Extract frames from a generated video to create scroll-driven 3D animations. Use AFTER video generation to get frame URLs for website creation. Returns array of Cloudinary frame URLs.',
  parameters: z.object({
    videoUrl: z.string().url().describe('The Cloudinary video URL from generate_video_frames'),
    frameCount: z.number().min(5).max(30).optional().describe('Number of frames to extract (default: 10, recommended: 10-20 for smooth scrolling)'),
  }),
};

/**
 * All cloud tools combined
 */
export const cloudTools = {
  enable_cloud: enableCloudTool,
  enable_cloud_with_table: enableCloudWithTableTool,
  create_table: createTableTool,
  run_sql: runSQLTool,
  create_storage_bucket: createStorageBucketTool,
  create_auth_user: createAuthUserTool,
  list_tables: listTablesTool,
  get_table_data: getTableDataTool,
  get_table_schema: getTableSchemaTool,
  get_current_project: getCurrentProjectTool,
  clone_repo: cloneRepoTool,
  generate_image: generateImageTool,
  generate_video_frames: generateVideoFramesTool,
  extract_video_frames: extractVideoFramesTool,
};

/**
 * Tool names for easy reference
 */
export const CLOUD_TOOL_NAMES = {
  ENABLE_CLOUD: 'enable_cloud',
  CREATE_TABLE: 'create_table',
  RUN_SQL: 'run_sql',
  CREATE_STORAGE_BUCKET: 'create_storage_bucket',
  CREATE_AUTH_USER: 'create_auth_user',
  LIST_TABLES: 'list_tables',
  GET_TABLE_DATA: 'get_table_data',
} as const;
