/**
 * Waitlist Join API
 * Allows users to join the waitlist by submitting their email
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

export async function action({ request, context }: ActionFunctionArgs) {
  const headers = new Headers();
  
  try {
    const body = await request.json();
    const { email } = body;
    
    if (!email) {
      return json(
        { success: false, error: 'Email is required' },
        { status: 400, headers }
      );
    }
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return json(
        { success: false, error: 'Please enter a valid email address' },
        { status: 400, headers }
      );
    }
    
    // Create Supabase client with service role to bypass RLS
    const supabase = createSupabaseClient(
      context.cloudflare.env.SUPABASE_URL,
      context.cloudflare.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );
    
    // Insert into waitlist
    const { data, error } = await supabase
      .from('waitlist_users')
      .insert({ email, status: 'pending' })
      .select()
      .single();
    
    if (error) {
      // Check if email already exists
      if (error.code === '23505') { // Unique violation
        return json(
          { success: false, error: 'This email is already on the waitlist' },
          { status: 400, headers }
        );
      }
      
      console.error('Waitlist insert error:', error);
      return json(
        { success: false, error: 'Failed to join waitlist. Please try again.' },
        { status: 500, headers }
      );
    }
    
    console.log('New waitlist signup:', email);
    
    return json(
      { 
        success: true, 
        message: 'Successfully joined the waitlist!',
        data 
      },
      { headers }
    );
    
  } catch (error) {
    console.error('Waitlist API error:', error);
    return json(
      { success: false, error: 'Internal server error' },
      { status: 500, headers }
    );
  }
}
