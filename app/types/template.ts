export interface Template {
  id: string;
  title: string;
  category: string;
  description?: string;
  prompt: string;
  thumbnail_url: string;
  is_premium: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
  is_active: boolean;
  view_count: number;
  copy_count: number;
}

export interface CreateTemplateInput {
  title: string;
  category: string;
  description?: string;
  prompt: string;
  thumbnail_url: string;
  is_premium: boolean;
}

export interface UpdateTemplateInput extends Partial<CreateTemplateInput> {
  id: string;
  is_active?: boolean;
}
