// Project type definitions

export type ProjectType = 'ecommerce' | 'custom' | null;

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  project_type: ProjectType;
  cloud_mode: 'default' | 'external';
  supabase_url: string | null;
  encrypted_key: string | null;
  status: 'active' | 'archived' | 'deleted';
  thumbnail_url: string | null;
  canvas_state: any | null;
  last_opened_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectTypeSelection {
  projectId: string;
  projectType: Exclude<ProjectType, null>;
}

export interface SetProjectTypeRequest {
  projectId: string;
  projectType: 'ecommerce' | 'custom';
}

export interface SetProjectTypeResponse {
  success: boolean;
  error?: string;
}
