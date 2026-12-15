import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Cole aqui a sua Project URL do Supabase (entre as aspas)
const supabaseUrl = 'https://fkhvxcsnabomzamsinnz.supabase.co';

// Cole aqui a sua chave anon public do Supabase (entre as aspas)
const supabaseAnonKey = 'sb_publishable_T136h9KhZAKAXhTrIVVNCw_C-HG5Ela';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});